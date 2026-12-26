/**
 * 注音禮物局 GIFT POST - 注音猜謎題庫與 37 個注音符號資料
 */
window.TEASER_PUZZLES = [
  { zhuyin: 'ㄓ ㄐ ㄊ', answer: '證件套 / 支架貼 / 指甲貼（剛好三字 ㄓ ㄐ ㄊ！）' },
  { zhuyin: 'ㄅ ㄨ ㄅ', answer: '保溫杯（交換禮物界的不敗王者！）' },
  { zhuyin: 'ㄒ ㄈ ㄌ ㄓ', answer: '香氛蠟燭（讓房間瞬間充滿儀式感）' },
  { zhuyin: 'ㄌ ㄧ ㄦ ㄐ', answer: '藍牙耳機（實用度滿分的熱門禮物）' },
  { zhuyin: 'ㄋ ㄋ ㄅ', answer: '暖暖包（寒流來襲最貼心的溫暖禮包）' },
  { zhuyin: 'ㄇ ㄎ ㄅ', answer: '馬克杯（每年一定會出現的經典好物）' },
  { zhuyin: 'ㄆ ㄌ ㄉ', answer: '拍立得（聚會現場馬上就能紀錄回憶！）' },
  { zhuyin: 'ㄐ ㄐ ㄢ ㄇ ㄑ', answer: '肩頸按摩器（上班族與學生都超愛）' }
];

window.ZHUYIN_CHARS = [
  'ㄅ', 'ㄆ', 'ㄇ', 'ㄈ', 'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ',
  'ㄍ', 'ㄎ', 'ㄏ', 'ㄐ', 'ㄑ', 'ㄒ', 'ㄓ', 'ㄔ',
  'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ',
  'ㄧ', 'ㄨ', 'ㄩ', 'ㄚ', 'ㄛ', 'ㄜ', 'ㄝ',
  'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ', 'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ', 'ㄦ'
];

window.DEMO_PLAYERS = [
  { name: '快樂鯉魚', gift: '保溫杯', zhuyin: 'ㄅ ㄨ ㄅ' },
  { name: '秋老虎', gift: '香氛蠟燭', zhuyin: 'ㄒ ㄈ ㄌ ㄓ' },
  { name: '阿明', gift: '無線滑鼠', zhuyin: 'ㄨ ㄒ ㄏ ㄕ' },
  { name: '小美', gift: '馬克杯', zhuyin: 'ㄇ ㄎ ㄅ' }
];

window.MASCOT_QUOTES = [
  '把願望寄成 ㄅㄆㄇ 吧！',
  '「ㄓ ㄐ ㄊ」你猜到是什麼禮物了嗎？',
  '拖曳我可以到處逛逛喔～',
  '滑鼠停在我身上會有七彩霓虹喔！',
  '記得追蹤「快樂鯉魚秋老虎」FB 粉專！',
  '聚會用「同桌模式」超方便，大家輪流寫願望！'
];

/**
 * 將心願禮物名稱自動轉換為開頭注音密碼（例如：「平安快樂」→「ㄆ ㄢ ㄎ ㄌ」）
 */
window.convertGiftToZhuyin = (() => {
  const collator = typeof Intl !== 'undefined'
    ? new Intl.Collator('zh-Hant-TW-u-co-zhuyin', { sensitivity: 'base' })
    : null;

  const anchors = [
    ['ㄅ', '巴'], ['ㄆ', '趴'], ['ㄇ', '媽'], ['ㄈ', '發'],
    ['ㄉ', '搭'], ['ㄊ', '他'], ['ㄋ', '那'], ['ㄌ', '拉'],
    ['ㄍ', '嘎'], ['ㄎ', '咖'], ['ㄏ', '哈'],
    ['ㄐ', '基'], ['ㄑ', '七'], ['ㄒ', '西'],
    ['ㄓ', '知'], ['ㄔ', '吃'], ['ㄕ', '詩'], ['ㄖ', '日'],
    ['ㄗ', '資'], ['ㄘ', '雌'], ['ㄙ', '思'],
    ['ㄧ', '一'], ['ㄨ', '屋'], ['ㄩ', '迂'],
    ['ㄚ', '啊'], ['ㄛ', '喔'], ['ㄜ', '鵝'],
    ['ㄞ', '哀'], ['ㄟ', '欸'], ['ㄠ', '熬'], ['ㄡ', '歐'],
    ['ㄢ', '安'], ['ㄣ', '恩'], ['ㄤ', '昂'], ['ㄦ', '兒']
  ];

  if (collator) {
    anchors.sort((a, b) => collator.compare(a[1], b[1]));
  }

  function getCharZhuyin(ch) {
    if (!collator) return '？';
    let result = anchors[0][0];
    for (let i = 0; i < anchors.length; i += 1) {
      if (collator.compare(ch, anchors[i][1]) >= 0) {
        result = anchors[i][0];
      } else {
        break;
      }
    }
    return result;
  }

  return function convert(text) {
    if (!text) return '';
    const tokens = [];
    let asciiBuffer = '';

    for (const ch of text.trim()) {
      if (/[\u4e00-\u9fff]/.test(ch)) {
        if (asciiBuffer) {
          tokens.push(asciiBuffer);
          asciiBuffer = '';
        }
        tokens.push(getCharZhuyin(ch));
      } else if (/[A-Za-z0-9]/.test(ch)) {
        asciiBuffer += ch;
      } else if (asciiBuffer) {
        tokens.push(asciiBuffer);
        asciiBuffer = '';
      }
    }
    if (asciiBuffer) tokens.push(asciiBuffer);

    return tokens.join(' ');
  };
})();
