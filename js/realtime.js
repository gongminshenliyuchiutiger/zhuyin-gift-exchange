/**
 * 注音驚喜製造所 - 免後端雙通道即時連線模組
 * 採用分散式雙通道平行備援（主通道 + 備援通道），支援主控端常駐與參與者端賽跑收斂。
 */
(() => {
  'use strict';

  const CHANNEL_A_URLS = [
    'https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm',
    'https://esm.run/trystero@0.27.0'
  ];

  const CHANNEL_B_URLS = [
    'https://cdn.jsdelivr.net/npm/@trystero-p2p/mqtt@0.27.0/+esm',
    'https://esm.run/@trystero-p2p/mqtt@0.27.0'
  ];

  const APP_ID_A = 'bopomofo.party.ch1.v1';
  const APP_ID_B = 'bopomofo.party.ch2.v1';

  async function importWithFallback(urls) {
    for (const url of urls) {
      try {
        return await import(url);
      } catch (_) {
        // 嘗試下一個備援來源
      }
    }
    throw new Error('無法載入即時連線模組');
  }

  function createChannelWrapper(joinRoomFn, appId, roomId, channelName) {
    const room = joinRoomFn({ appId, identity: 'none' }, roomId);
    const make = (name) => {
      const act = room.makeAction(name);
      return {
        send: (data, opts) => act.send(data, opts),
        on: (handler) => act.onMessage((data, meta) => handler(data, meta?.peerId ?? meta))
      };
    };

    const hello = make('hello');
    const sync = make('sync');
    const ack = make('ack');
    const ping = make('ping');
    const pong = make('pong');
    const wish = make('wish');
    const wdel = make('wdel');

    return {
      channelName,
      room,
      actions: {
        sendHello: hello.send, onHello: hello.on,
        sendSync: sync.send, onSync: sync.on,
        sendAck: ack.send, onAck: ack.on,
        sendPing: ping.send, onPing: ping.on,
        sendPong: pong.send, onPong: pong.on,
        sendWish: wish.send, onWish: wish.on,
        sendWdel: wdel.send, onWdel: wdel.on
      }
    };
  }

  /**
   * 建立即時連線控制器
   */
  window.createRealtimeEngine = (options) => {
    const {
      isHost,
      roomId,
      onStatusChange,
      onPeersChange,
      onHostHello,
      onHostPing,
      onHostWish,
      onHostWdel,
      onClientSync,
      onClientAck,
      onClientPong
    } = options;

    let modA = null;
    let modB = null;
    let chA = null;
    let chB = null;
    let lockedChannel = null;
    let raceTimer = null;
    let heartbeatTimer = null;
    let destroyed = false;
    const peerSetA = new Set();
    const peerSetB = new Set();
    const pendingAckMap = new Map();

    function notifyPeerCount() {
      if (typeof onPeersChange === 'function') {
        const union = new Set([...peerSetA, ...peerSetB]);
        onPeersChange(union.size);
      }
    }

    async function leaveAll() {
      clearTimeout(raceTimer);
      clearInterval(heartbeatTimer);
      peerSetA.clear();
      peerSetB.clear();
      notifyPeerCount();

      if (chA) {
        try { await chA.room.leave(); } catch (_) {}
        chA = null;
      }
      if (chB) {
        try { await chB.room.leave(); } catch (_) {}
        chB = null;
      }
      lockedChannel = null;
    }

    function bindHostHandlers(wrapper, peerSet) {
      const { room, actions } = wrapper;

      room.onPeerJoin((peerId) => {
        peerSet.add(peerId);
        notifyPeerCount();
      });

      room.onPeerLeave((peerId) => {
        peerSet.delete(peerId);
        notifyPeerCount();
      });

      actions.onHello((data, peerId) => {
        if (typeof onHostHello === 'function') {
          const syncPayload = onHostHello(data, peerId);
          if (syncPayload) {
            actions.sendSync(syncPayload, { target: peerId }).catch(() => {});
          }
        }
      });

      actions.onPing((data, peerId) => {
        if (typeof onHostPing === 'function') {
          const pongPayload = onHostPing(data, peerId);
          if (pongPayload) {
            actions.sendPong(pongPayload, { target: peerId }).catch(() => {});
          }
        }
      });

      actions.onWish((data, peerId) => {
        if (typeof onHostWish === 'function') {
          const ackPayload = onHostWish(data, peerId);
          if (ackPayload) {
            actions.sendAck(ackPayload, { target: peerId }).catch(() => {});
          }
        }
      });

      actions.onWdel((data, peerId) => {
        if (typeof onHostWdel === 'function') {
          const ackPayload = onHostWdel(data, peerId);
          if (ackPayload) {
            actions.sendAck(ackPayload, { target: peerId }).catch(() => {});
          }
        }
      });
    }

    function bindClientHandlers(wrapper, otherGetter) {
      const { actions } = wrapper;

      actions.onSync((data) => {
        if (!lockedChannel) {
          lockedChannel = wrapper;
          const other = otherGetter();
          if (other && other !== wrapper) {
            other.room.leave().catch(() => {});
          }
          clearTimeout(raceTimer);
        }
        onStatusChange?.('connected');
        onClientSync?.(data);
      });

      actions.onAck((data) => {
        if (data?.msgId && pendingAckMap.has(data.msgId)) {
          const entry = pendingAckMap.get(data.msgId);
          clearTimeout(entry.timer);
          pendingAckMap.delete(data.msgId);
        }
        onClientAck?.(data);
      });

      actions.onPong((data) => {
        onStatusChange?.('connected');
        onClientPong?.(data);
      });
    }

    async function connect(clientHelloPayload) {
      if (destroyed) return;
      await leaveAll();
      onStatusChange?.('connecting');

      try {
        if (!modA) modA = await importWithFallback(CHANNEL_A_URLS);
      } catch (_) {
        // 主通道載入失敗時仍嘗試備援通道
      }

      if (isHost) {
        try {
          if (!modB) modB = await importWithFallback(CHANNEL_B_URLS);
        } catch (_) {}

        if (modA) {
          chA = createChannelWrapper(modA.joinRoom, APP_ID_A, roomId, 'A');
          bindHostHandlers(chA, peerSetA);
        }
        if (modB) {
          chB = createChannelWrapper(modB.joinRoom, APP_ID_B, roomId, 'B');
          bindHostHandlers(chB, peerSetB);
        }

        if (chA || chB) {
          onStatusChange?.('connected');
        } else {
          onStatusChange?.('disconnected');
        }
      } else {
        // 參與者端：先連主通道，若 1.2 秒內未收到 sync 則平行開啟備援通道賽跑
        if (modA) {
          chA = createChannelWrapper(modA.joinRoom, APP_ID_A, roomId, 'A');
          bindClientHandlers(chA, () => chB);
          chA.actions.sendHello(clientHelloPayload).catch(() => {});
        }

        raceTimer = setTimeout(async () => {
          if (destroyed || lockedChannel) return;
          try {
            if (!modB) modB = await importWithFallback(CHANNEL_B_URLS);
            if (destroyed || lockedChannel) return;
            chB = createChannelWrapper(modB.joinRoom, APP_ID_B, roomId, 'B');
            bindClientHandlers(chB, () => chA);
            chB.actions.sendHello(clientHelloPayload).catch(() => {});
          } catch (_) {
            if (!chA) onStatusChange?.('disconnected');
          }
        }, modA ? 1200 : 10);

        heartbeatTimer = setInterval(() => {
          if (destroyed) return;
          const payload = options.getClientPingPayload?.();
          if (!payload) return;
          const target = lockedChannel || chA || chB;
          if (target) {
            target.actions.sendPing(payload).catch(() => {});
          }
        }, 4500);
      }
    }

    function broadcastSync(syncPayload) {
      if (!isHost) return;
      if (chA) chA.actions.sendSync(syncPayload).catch(() => {});
      if (chB) chB.actions.sendSync(syncPayload).catch(() => {});
    }

    function sendReliable(actionKey, payload) {
      const msgId = payload.msgId || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const fullPayload = { ...payload, msgId };

      const attemptSend = (retriesLeft) => {
        if (destroyed) return;
        const target = lockedChannel || chA || chB;
        const sender = target?.actions?.[actionKey];
        if (sender) {
          sender(fullPayload).catch(() => {});
        }

        const timer = setTimeout(() => {
          if (!pendingAckMap.has(msgId)) return;
          if (retriesLeft > 0) {
            const helloPayload = options.getClientHelloPayload?.();
            if (helloPayload) {
              connect(helloPayload).then(() => attemptSend(retriesLeft - 1));
            } else {
              attemptSend(retriesLeft - 1);
            }
          } else {
            pendingAckMap.delete(msgId);
            onStatusChange?.('disconnected');
          }
        }, 2500);

        pendingAckMap.set(msgId, { timer, payload: fullPayload });
      };

      attemptSend(3);
    }

    function sendClientHello(payload) {
      const target = lockedChannel || chA || chB;
      if (target) {
        target.actions.sendHello(payload).catch(() => {});
      }
    }

    function sendClientPing(payload) {
      const target = lockedChannel || chA || chB;
      if (target) {
        target.actions.sendPing(payload).catch(() => {});
      }
    }

    async function destroy() {
      destroyed = true;
      for (const entry of pendingAckMap.values()) {
        clearTimeout(entry.timer);
      }
      pendingAckMap.clear();
      await leaveAll();
    }

    return {
      connect,
      broadcastSync,
      sendReliable,
      sendClientHello,
      sendClientPing,
      destroy
    };
  };
})();
