const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const storage = {
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },
};

const state = {
  profile: storage.get("lingxi_profile", null),
  history: storage.get("lingxi_history", []),
  chat: storage.get("lingxi_chat", []),
};

const keywords = ["调整节奏", "温柔推进", "清理旧事", "贵人靠近", "边界感", "稳住内心", "主动表达"];
const colors = ["松石绿", "月白", "胭脂红", "琥珀金", "墨蓝", "竹青", "暖灰"];
const tarotCards = [
  { name: "星星", image: "assets/tarot/star.jpg", meaning: "希望、修复、慢慢看见答案", score: 2, upright: "有希望，但需要时间恢复和验证", reversed: "希望感变弱，容易把期待投到不够确定的人或事上" },
  { name: "女祭司", image: "assets/tarot/priestess.jpg", meaning: "直觉、秘密、保持观察", score: 0, upright: "信息还没完全公开，适合观察，不适合逼问", reversed: "有隐瞒、误判或自己想太多的可能" },
  { name: "节制", image: "assets/tarot/temperance.jpg", meaning: "磨合、平衡、不要急", score: 1, upright: "可以慢慢磨合，靠沟通和节奏调整推进", reversed: "节奏不合，双方都不太愿意迁就" },
  { name: "恋人", image: "assets/tarot/lovers.jpg", meaning: "选择、吸引、关系课题", score: 2, upright: "有吸引和选择机会，但需要明确立场", reversed: "选择摇摆，关系或合作容易卡在不确定里" },
  { name: "太阳", image: "assets/tarot/sun.jpg", meaning: "清晰、显化、正向能量", score: 3, upright: "结果偏正向，事情有机会明朗和推进", reversed: "不是没机会，但热度不足，结果会打折" },
  { name: "隐士", image: "assets/tarot/hermit.jpg", meaning: "独处、复盘、向内寻找", score: -1, upright: "需要冷静和独处，不宜急着推进", reversed: "过度封闭或逃避，让事情停滞" },
  { name: "命运之轮", image: "assets/tarot/wheel.jpg", meaning: "转折、机会、周期变化", score: 1, upright: "会有变化和转机，但节奏不完全由你控制", reversed: "短期反复较多，容易遇到计划外阻力" },
  { name: "力量", image: "assets/tarot/strength.jpg", meaning: "耐心、勇气、柔软的控制感", score: 2, upright: "靠耐心和稳定行动能把局面拉回来", reversed: "内耗或控制欲会拖累结果，需要先稳住自己" },
];
const tarotRoles = ["现状", "阻碍", "建议"];
const aiTarotEndpoint = "/api/tarot-reading";
let latestTarotHtml = "";

function daySeed() {
  const today = new Date();
  const base = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}-${state.profile?.birthDate || "guest"}`;
  return Array.from(base).reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

function pick(list, offset = 0) {
  return list[(daySeed() + offset) % list.length];
}

function score(offset) {
  return 68 + ((daySeed() + offset * 11) % 25);
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function fillSelect(select, values, formatter) {
  const current = select.value;
  select.innerHTML = values.map((value) => `<option value="${value}">${formatter(value)}</option>`).join("");
  if (values.map(String).includes(current)) select.value = current;
}

function setupDatePicker(prefix, defaultDate) {
  const year = $(`[name="${prefix}Year"]`);
  const month = $(`[name="${prefix}Month"]`);
  const day = $(`[name="${prefix}Day"]`);
  const nowYear = new Date().getFullYear();
  fillSelect(year, Array.from({ length: 80 }, (_, index) => nowYear - index), (value) => `${value}年`);
  fillSelect(month, Array.from({ length: 12 }, (_, index) => index + 1), (value) => `${value}月`);

  function refreshDays() {
    const total = daysInMonth(Number(year.value), Number(month.value));
    fillSelect(day, Array.from({ length: total }, (_, index) => index + 1), (value) => `${value}日`);
  }

  year.addEventListener("change", refreshDays);
  month.addEventListener("change", refreshDays);

  if (defaultDate) {
    const [savedYear, savedMonth, savedDay] = defaultDate.split("-").map(Number);
    year.value = String(savedYear);
    month.value = String(savedMonth);
    refreshDays();
    day.value = String(savedDay);
  } else {
    year.value = String(nowYear - 25);
    month.value = "1";
    refreshDays();
    day.value = "1";
  }
}

function readDate(prefix) {
  const year = $(`[name="${prefix}Year"]`).value;
  const month = pad($(`[name="${prefix}Month"]`).value);
  const day = pad($(`[name="${prefix}Day"]`).value);
  return `${year}-${month}-${day}`;
}

function renderDaily() {
  const keyword = pick(keywords);
  const focus = state.profile?.focus || "感情";
  const adviceMap = {
    感情: "今天适合把期待说清楚，但不必用试探换安全感。",
    事业: "今天适合推进具体任务，先完成一个小闭环再谈更大计划。",
    财运: "今天适合复盘支出和资源，不适合因为情绪做决定。",
    学业: "今天适合回到基础，越是焦虑越要拆小目标。",
    人际: "今天适合筛掉消耗你的对话，把精力留给真正在意的人。",
    自我成长: "今天适合整理心绪，给自己一个清晰但不苛刻的安排。",
  };
  $("#todayLabel").textContent = new Date().toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });
  $("#dailyKeyword").textContent = keyword;
  $("#dailySummary").textContent = adviceMap[focus] || adviceMap["感情"];
  $("#dailyScore").textContent = score(1);
  $("#loveScore").textContent = score(2);
  $("#workScore").textContent = score(3);
  $("#wealthScore").textContent = score(4);
  $("#energyScore").textContent = score(5);
  $("#dailyDo").textContent = `整理计划、真诚沟通、使用${pick(colors, 1)}系小物`;
  $("#dailyDont").textContent = "冲动承诺、反复试探、把短暂情绪当成最终答案";
}

function navigate(target) {
  $$(".screen").forEach((screen) => screen.classList.toggle("active", screen.id === target));
  $$(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.target === target));
  if (target === "history") renderHistory();
  if (target === "chat") renderChat();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 1800);
}

function saveHistory(type, title, content) {
  state.history.unshift({
    id: Date.now(),
    type,
    title,
    content,
    createdAt: new Date().toLocaleString("zh-CN"),
  });
  state.history = state.history.slice(0, 30);
  storage.set("lingxi_history", state.history);
}

function profileArchetype(profile) {
  if (!profile?.birthDate) return "月光观察者";
  const month = Number(profile.birthDate.split("-")[1]);
  if ([3, 4, 5].includes(month)) return "春木生发型";
  if ([6, 7, 8].includes(month)) return "盛夏行动型";
  if ([9, 10, 11].includes(month)) return "秋金判断型";
  return "冬水沉思型";
}

function buildProfileReport(profile) {
  const archetype = profileArchetype(profile);
  const name = profile.nickname || "你";
  return {
    title: `${name}的关键词：${archetype}`,
    html: `
      <p><strong>性格底色：</strong>${name}属于${archetype}，直觉敏锐，遇到重要关系和选择时，会先在心里反复推演。你的优势不是立刻冲出去，而是能从细节里判断局势。</p>
      <p><strong>情感模式：</strong>你在关系里重视稳定回应。若对方忽冷忽热，你容易把注意力放在“他到底怎么想”，这会放大消耗。更适合你的关系，是有明确表达、节奏稳定、行动持续的人。</p>
      <p><strong>事业优势：</strong>你适合做需要判断、审美、沟通或长期积累的事情。近期不宜一次推翻所有计划，先从一个可见成果开始，会比等待完美时机更有帮助。</p>
      <p><strong>近期提醒：</strong>围绕${profile.focus}的问题，答案不会只来自外部信号。你需要把“我真正想要什么”和“我害怕失去什么”分开看。</p>
      <ul><li>给自己设置一个三天内能完成的小行动。</li><li>遇到含糊的人或事，先看行动稳定性。</li><li>保留神秘感，但不要把沉默误读成命运安排。</li></ul>
    `,
  };
}

function renderProfileForm() {
  if (!state.profile) return;
  const form = $("#profileForm");
  form.nickname.value = state.profile.nickname || "";
  setupDatePicker("birth", state.profile.birthDate);
  form.birthTime.value = state.profile.birthTime || "unknown";
  form.focus.value = state.profile.focus || "感情";
  const report = buildProfileReport(state.profile);
  $("#reportTitle").textContent = report.title;
  $("#reportContent").innerHTML = report.html;
  $("#profileReport").classList.remove("hidden");
}

function aiReply(question) {
  const focus = state.profile?.focus || "你最在意的方向";
  const archetype = profileArchetype(state.profile);
  const lower = question.toLowerCase();
  let topic = "这件事";
  if (question.includes("感情") || question.includes("他") || question.includes("她") || question.includes("复合")) topic = "这段关系";
  if (question.includes("工作") || question.includes("事业") || question.includes("离职")) topic = "事业选择";
  if (question.includes("财") || question.includes("钱")) topic = "财务状态";
  if (lower.includes("死") || question.includes("生病") || question.includes("投资")) {
    return "这个问题更适合交给现实里的专业支持来判断。我可以陪你整理情绪和决策思路，但不会对健康、生命或投资结果做断言。先把能确认的信息列出来，再找可信任的人一起看。";
  }
  return `我听见你真正想确认的是“${topic}接下来有没有更清晰的方向”。结合你的${archetype}特质，你容易在不确定时反复寻找信号，但答案更适合从行动稳定性里看。\n\n从${focus}角度看，近期的关键词是“${pick(keywords, 2)}”。这不是让你等待命运给答案，而是提醒你先做一个小验证：看对方或环境是否愿意给出明确回应、具体时间和持续行动。\n\n建议你接下来三天做一件事：把最想确认的问题用一句话表达出来。若对方回避、拖延或只给情绪价值，你就先把重心收回自己。`;
}

function renderChat() {
  const messages = $("#messages");
  if (!state.chat.length) {
    state.chat = [{ role: "ai", content: "我是灵犀。你可以问感情、事业、财运或最近的状态，我会给你偏娱乐和陪伴向的分析，也会尽量把建议落到现实行动上。" }];
  }
  messages.innerHTML = state.chat.map((msg) => `<div class="message ${msg.role}">${msg.content.replace(/\n/g, "<br>")}</div>`).join("");
  messages.scrollTop = messages.scrollHeight;
  storage.set("lingxi_chat", state.chat);
}

function detectQuestionType(question) {
  if (/复合|回头|回来|联系|想我|喜欢|爱|感情|恋爱|关系|正缘|他|她/.test(question)) return "love";
  if (/工作|事业|离职|跳槽|offer|面试|升职|项目|合作/.test(question)) return "career";
  if (/钱|财|收入|投资|生意|赚钱|亏|涨|跌/.test(question)) return "money";
  if (/要不要|是否|能不能|可不可以|适合不适合|选|选择/.test(question)) return "choice";
  if (/什么时候|多久|几月|今年|未来|结果|成功|成吗|会不会/.test(question)) return "outcome";
  return "general";
}

function cardLine(card) {
  return card.reversed ? card.reversed : card.upright;
}

function cardScore(card, index) {
  const weight = [1.1, 1.2, 1.4][index] || 1;
  const direction = card.reversed ? -1 : 1;
  return card.score * direction * weight;
}

function evaluateSpread(type, total, cards) {
  const [current, block, advice] = cards;
  const uprightCount = cards.filter((card) => !card.reversed).length;
  const hasSun = cards.some((card) => card.name === "太阳" && !card.reversed);
  const hasWheel = cards.some((card) => card.name === "命运之轮");
  const adviceStrong = !advice.reversed && ["太阳", "力量", "星星", "节制"].includes(advice.name);
  const heavyBlock = block.reversed || ["隐士", "女祭司"].includes(block.name);
  const tone = total >= 3 || hasSun ? "positive" : total <= -1.5 || (heavyBlock && uprightCount <= 1) ? "negative" : "mixed";
  return { tone, hasSun, hasWheel, adviceStrong, heavyBlock, current, block, advice };
}

function contextualMeaning(card, type) {
  const direction = card.reversed ? "reversed" : "upright";
  const matrix = {
    星星: {
      love: { upright: "这段关系还有温度，像是受过伤之后重新恢复信任；它不是马上复合或确定，但仍有慢慢靠近的空间。", reversed: "你对这段关系的期待比现实回应更亮，对方未必没有感觉，但现在给不出足够稳定的确认。" },
      career: { upright: "事业上有修复和新机会，适合把长期目标重新点亮。", reversed: "你可能在等一个理想机会，但现实资源还没有跟上。" },
      money: { upright: "财务会慢慢回暖，靠持续积累，不靠一把翻盘。", reversed: "收益预期容易被放大，短期不要把希望押在单一机会。" },
      choice: { upright: "这个选择有成长空间，但需要给它时间验证。", reversed: "你想选择它，多半是因为舍不得期待，而不是条件已经成熟。" },
      general: { upright: "局面在恢复，答案会随着时间变清楚。", reversed: "现在最大的问题是期待过高，现实证据还不够。" },
    },
    女祭司: {
      love: { upright: "对方心里有保留，关系里有没说出口的部分；现在更适合观察真实行动。", reversed: "这张逆位通常指暧昧、隐瞒或误读，你可能把沉默解读成深情。" },
      career: { upright: "信息还没完全公开，适合先收集内部消息。", reversed: "条件不透明，容易因为误判而做错决定。" },
      money: { upright: "账目、规则或风险细节需要再看一遍。", reversed: "有隐藏成本或信息差，不适合凭感觉投入。" },
      choice: { upright: "先不要急着表态，关键答案还藏在细节里。", reversed: "别靠猜测做选择，需要拿到明确事实。" },
      general: { upright: "事情表面平静，真正的重点还没浮出来。", reversed: "直觉可能混着焦虑，需要回到事实。" },
    },
    节制: {
      love: { upright: "关系有磨合空间，适合慢慢恢复沟通节奏。", reversed: "双方节奏不一致，一个想推进，一个想躲开，容易越聊越累。" },
      career: { upright: "事情能成，但要靠协调和分阶段推进。", reversed: "配合度不足，流程或合作关系会拖慢结果。" },
      money: { upright: "适合稳健调整收支，不适合激进操作。", reversed: "现金流或节奏失衡，容易一边补一边漏。" },
      choice: { upright: "可以选中间路线，先小范围尝试。", reversed: "现在不是最佳拍板时机，需要先把冲突项摆平。" },
      general: { upright: "答案在平衡里，不在极端选择里。", reversed: "失衡感明显，需要先降速。" },
    },
    恋人: {
      love: { upright: "这里有真实吸引，也有互相选择的可能；关键是双方是否愿意公开站到同一边。", reversed: "吸引还在，但承诺摇摆，容易停在暧昧、比较或反复选择里。" },
      career: { upright: "合作或 offer 有匹配度，但你要确认价值观和条件。", reversed: "选择看似诱人，实际可能和你的长期方向不一致。" },
      money: { upright: "适合通过合作、人脉或共同项目带来机会。", reversed: "容易因人情、关系或冲动消费影响判断。" },
      choice: { upright: "偏向可以选，但你必须清楚自己真正想要什么。", reversed: "你还没有选定，或者对方也没有给出确定选择。" },
      general: { upright: "这是一次重要选择，不只是运气问题。", reversed: "摇摆本身就是答案的一部分。" },
    },
    太阳: {
      love: { upright: "牌面很亮，对方态度有机会变清楚，关系会往更坦白的方向走。", reversed: "不是没希望，但热度下降，开心之外还缺少稳定承诺。" },
      career: { upright: "结果偏好，容易被看见、被认可或推进成功。", reversed: "能见度有，但成果会打折，需要补执行细节。" },
      money: { upright: "财运偏正向，适合公开透明、可核验的机会。", reversed: "看起来光鲜，但实际回报没那么满。" },
      choice: { upright: "偏向选择它，至少这条路更清楚、更有正反馈。", reversed: "可以考虑，但别只看表面好处。" },
      general: { upright: "这是明确的正向牌，事情会更清楚。", reversed: "方向不坏，但结果不会像想象中那么满。" },
    },
    隐士: {
      love: { upright: "对方或你自己都在后退思考，短期主动性弱；这不是热烈推进的牌。", reversed: "逃避和冷处理明显，越追问越容易让关系更僵。" },
      career: { upright: "适合沉下去学习、复盘和准备，不适合急着跳。", reversed: "容易闭门造车或拖延，现实机会会被错过。" },
      money: { upright: "适合保守整理，不适合高调下注。", reversed: "因为怕亏而不敢看清问题，反而会拖大风险。" },
      choice: { upright: "先停一下，独处后答案会更准。", reversed: "你可能用逃避伪装成谨慎。" },
      general: { upright: "现在要先看清自己，不是逼外界给答案。", reversed: "停滞来自回避，需要面对。" },
    },
    命运之轮: {
      love: { upright: "关系会有转折，可能出现联系、偶遇或态度变化，但节奏不完全由你控制。", reversed: "反复感强，容易一阵靠近一阵退开。" },
      career: { upright: "机会窗口会打开，适合顺势抓住变化。", reversed: "变化不稳定，计划容易被临时因素打乱。" },
      money: { upright: "有周期性机会，但要知道什么时候进退。", reversed: "波动偏大，不适合把不可控当成运气。" },
      choice: { upright: "可以等一个外部信号，局面很快会变。", reversed: "别被短期变化牵着走，先稳住基本盘。" },
      general: { upright: "局面正在转动，答案不是静态的。", reversed: "反复会持续一阵，需要降低控制欲。" },
    },
    力量: {
      love: { upright: "这段关系需要温柔但坚定地处理，靠稳定存在感，而不是情绪拉扯。", reversed: "内耗、试探或控制欲会消耗吸引力。" },
      career: { upright: "你有能力扛住压力，只要节奏稳定，局面会被你拉回来。", reversed: "现在不是能力不够，是能量被消耗太多。" },
      money: { upright: "适合靠纪律、预算和持续行动改善。", reversed: "容易因为焦虑破坏原本的计划。" },
      choice: { upright: "偏向继续，但要用耐心掌控节奏。", reversed: "先不要硬撑，恢复状态比立刻证明自己更重要。" },
      general: { upright: "真正的力量是稳，不是急着赢。", reversed: "先处理内耗，否则好牌也会被消耗掉。" },
    },
  };
  const meanings = matrix[card.name] || {};
  return (meanings[type] || meanings.general || {})[direction] || cardLine(card);
}

function buildDirectAnswer(type, evaluation) {
  const { tone, heavyBlock, adviceStrong, hasWheel } = evaluation;
  const answers = {
    love: { positive: "答案偏肯定：这段关系还有机会，不是单方面空想。但它要靠真实互动推进，不能只靠等。", mixed: "答案偏谨慎：有牵扯、有情绪，也可能有吸引，但现在还没有稳定到可以下定论。", negative: "答案偏否定：短期很难按你期待的方向走，对方的状态、诚意或行动力不足。" },
    career: { positive: "答案偏肯定：可以推进，牌面支持你把这件事往前做。", mixed: "答案偏谨慎：不是不能做，但需要先补信息、谈条件、控节奏。", negative: "答案偏否定：现在硬冲不划算，阻力和消耗会比收益更明显。" },
    money: { positive: "答案偏正向：财务有改善机会，但更像稳步回升，不是靠冒险暴涨。", mixed: "答案偏保守：能看见机会，但风险和收益还不对称。", negative: "答案偏否定：这笔钱或这个机会风险偏高，先不要冲动投入。" },
    choice: { positive: "答案偏向可以选：这条路有正反馈，但要把边界和条件讲清楚。", mixed: "答案是先验证再选：别现在就把自己完全押进去。", negative: "答案偏向暂缓：现在做决定容易被不完整的信息带偏。" },
    outcome: { positive: "结果偏正向：后续会有推进或变清楚的信号。", mixed: "结果未定：接下来会有变量，关键看中途有没有实际行动。", negative: "短期结果偏弱：它不会很快按你期待的方式落地。" },
    general: { positive: "整体偏顺：值得继续推进，但要保持清醒。", mixed: "局面一半一半：真正的转折点在你下一步怎么处理。", negative: "卡点明显：现在不适合硬扛，需要先调整策略。" },
  };
  let answer = answers[type][tone];
  if (heavyBlock) answer += " 牌阵里的阻碍位很重，说明问题不在有没有缘分或机会，而在信息、节奏或回避。";
  if (adviceStrong) answer += " 好处是建议位能接住局面，只要处理方式对，结果还有被拉回来的空间。";
  if (hasWheel) answer += " 命运之轮出现时，事情会动，不会一直停在现在这个样子。";
  return answer;
}

function buildSynthesis(type, evaluation) {
  const { tone, current, block, advice } = evaluation;
  const bridges = {
    love: "这组牌看的是关系里的真实流动：现状有没有情感基础，阻碍是不是来自沉默、摇摆或节奏不合，建议位则指出你该主动、等待还是收回。",
    career: "这组牌看的是事情能不能落地：现状代表机会本身，阻碍代表资源和流程里的卡点，建议位代表你最适合采取的推进方式。",
    money: "这组牌看的是风险和回报是否匹配：现状代表机会质量，阻碍代表隐藏成本，建议位代表你该保守、观察还是小步验证。",
    choice: "这组牌看的是选择背后的代价：现状说明你为什么动心，阻碍说明你现在看不清哪里，建议位说明应该用什么标准决定。",
    outcome: "这组牌看的是未来一段时间的走向：现状是起点，阻碍是中途变量，建议位是影响结果的关键动作。",
    general: "这组牌看的是局势的能量流向：现状、阻碍和建议三张牌连起来，重点不是一句吉凶，而是你该怎么把局面带向更清楚。",
  };
  const ending = {
    positive: "所以这不是空泛的好运，而是已经有可以承接结果的条件；你要做的是顺势把事情说清、做实。",
    mixed: "所以这不是纯粹的好或坏，而是一个需要验证的局面；真正的答案会从对方或现实是否配合你开始显现。",
    negative: "所以牌面不是在吓你，而是在提醒你别继续用期待补现实的空缺；先止住消耗，比继续硬推更重要。",
  };
  return `${bridges[type]}现状位的${current.name}${current.reversed ? "逆位" : "正位"}说明${contextualMeaning(current, type)}阻碍位的${block.name}${block.reversed ? "逆位" : "正位"}点出${contextualMeaning(block, type)}建议位的${advice.name}${advice.reversed ? "逆位" : "正位"}给出的钥匙是：${contextualMeaning(advice, type)}${ending[tone]}`;
}

function buildGuidance(type, evaluation) {
  const { tone, advice } = evaluation;
  const move = {
    love: tone === "positive" ? "可以给一次明确、轻一点的主动，比如约一个具体时间见面或把真实感受说清。" : tone === "negative" ? "先停止追问和试探，看对方会不会自己拿出行动；没有行动，就把期待收回来。" : "先别急着定义关系，用一到两周观察对方是否稳定回应、是否愿意见面、是否兑现承诺。",
    career: tone === "positive" ? "把下一步拆成明确交付物，主动争取资源和时间表。" : tone === "negative" ? "先暂停重大决定，复盘成本、角色和承诺是否真实存在。" : "先做低成本试探：问清条件、确认资源、拿到书面或明确承诺。",
    money: tone === "positive" ? "只做自己看得懂、能承受波动的部分，稳扎稳打。" : tone === "negative" ? "先不投入新增资金，把预算、止损线和最坏情况写下来。" : "控制仓位或成本，先观察一个周期，不要为了焦虑去赌结果。",
    choice: tone === "positive" ? "可以往前走，但先把底线、期限和退出条件定好。" : tone === "negative" ? "先不要选，等核心信息补齐之后再决定。" : "给自己设一个验证点：满足就继续，不满足就暂停。",
    outcome: tone === "positive" ? "接下来留意明确消息、邀约、审批或行动落地，这些会是结果靠近的信号。" : tone === "negative" ? "短期别把它当唯一答案，先准备替代方案。" : "看最近一到两周有没有实质变化，没有变化就降低投入。",
    general: tone === "positive" ? "顺势推进，但把承诺落到具体行动上。" : tone === "negative" ? "先修正策略，不要继续消耗在同一个卡点。" : "先做一件能验证局面的小事，再决定要不要继续加码。",
  };
  return `${move[type]}这张建议牌是${advice.name}${advice.reversed ? "逆位" : "正位"}，它提醒你：${contextualMeaning(advice, type)}`;
}

function buildTarotSummary(question, cards) {
  const type = detectQuestionType(question);
  const total = cards.reduce((sum, card, index) => sum + cardScore(card, index), 0);
  const evaluation = evaluateSpread(type, total, cards);
  return {
    answer: buildDirectAnswer(type, evaluation),
    reading: buildSynthesis(type, evaluation),
    guidance: buildGuidance(type, evaluation),
  };
}

function localTarotSummary(question, cards) {
  const summary = buildTarotSummary(question, cards);
  return `${summary.answer}\n\n${summary.reading}\n\n${summary.guidance}`;
}

function normalizeAiTarotText(value) {
  if (!value) return "";
  return String(value)
    .replace(/#+\s*/g, "")
    .replace(/^\s*大师解读[:：]\s*/g, "")
    .trim();
}

async function requestAiTarotReading(question, cards) {
  const response = await fetch(aiTarotEndpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question,
      spread: cards.map((card) => ({
        role: card.role,
        name: card.name,
        direction: card.reversed ? "逆位" : "正位",
        keyword: card.meaning,
      })),
    }),
  });
  if (!response.ok) throw new Error(`AI tarot request failed: ${response.status}`);
  const data = await response.json();
  return normalizeAiTarotText(data.reading);
}

function drawTarot() {
  const question = $("#tarotQuestion").value.trim() || "我现在最需要看见什么？";
  const stage = $(".tarot-stage");
  const button = $("#drawTarotBtn");
  const cards = $$(".tarot-card");
  button.disabled = true;
  button.textContent = "正在洗牌...";
  $("#tarotStatus").textContent = "请在心里把问题说完整，牌阵正在成形。";
  $("#tarotResult").classList.add("hidden");
  cards.forEach((card) => card.classList.remove("revealed"));
  stage.classList.add("shuffling");

  setTimeout(async () => {
    const seed = Date.now() + question.length * 17;
    const deck = [...tarotCards].sort((a, b) => ((seed + a.name.charCodeAt(0)) % 13) - ((seed + b.name.charCodeAt(0)) % 13));
    const picked = deck.slice(0, 3).map((card, index) => ({
      ...card,
      role: tarotRoles[index],
      reversed: (seed + index) % 2 === 0,
    }));
    stage.classList.remove("shuffling");
    cards.forEach((card, index) => {
      setTimeout(() => card.classList.add("revealed"), index * 180);
    });
    let aiReading = "";
    try {
      $("#tarotStatus").textContent = "牌已经落位，正在请命理师综合解读。";
      aiReading = await requestAiTarotReading(question, picked);
    } catch {
      aiReading = localTarotSummary(question, picked);
    }
    latestTarotHtml = `
      <div class="report-head"><span>三牌结果</span><button class="ghost-btn small" data-action="saveTarot">保存</button></div>
      <h3>${picked.map((card) => `${card.name}${card.reversed ? "逆位" : "正位"}`).join(" · ")}</h3>
      <p><strong>问题：</strong>${question}</p>
      <div class="tarot-spread">
        ${picked
          .map(
            (card) => `
              <section class="tarot-reading-card">
                <img class="tarot-art" src="${card.image}" alt="${card.name}" />
                <div>
                  <span class="tarot-role">${card.role}</span>
                  <h4>${card.name}${card.reversed ? "逆位" : "正位"}</h4>
                  <p><strong>关键词：</strong>${card.meaning}</p>
                </div>
              </section>
            `,
          )
          .join("")}
      </div>
      <div class="tarot-summary">
        <strong>命理师解读</strong>
        <p>${aiReading.replace(/\n/g, "<br>")}</p>
      </div>
    `;
    $("#tarotResult").innerHTML = latestTarotHtml;
    $("#tarotResult").classList.remove("hidden");
    $("#tarotStatus").textContent = "三张牌已经落位，可以查看现状、阻碍和建议。";
    button.disabled = false;
    button.textContent = "重新洗牌";
  }, 1100);
}

function renderMatch(data) {
  const scoreValue = 62 + ((data.targetBirth.replaceAll("-", "").split("").reduce((a, n) => a + Number(n), 0) + daySeed()) % 31);
  const name = data.targetName || "TA";
  const html = `
    <div class="report-head"><span>合盘建议</span><button class="ghost-btn small" data-action="saveMatch">保存</button></div>
    <h3>你和${name}的缘分指数：${scoreValue}</h3>
    <p><strong>关系吸引：</strong>你们之间容易被彼此的不同点吸引，初期会有新鲜感，也容易因为表达节奏不同而产生误会。</p>
    <p><strong>沟通模式：</strong>${data.relation}关系里最关键的是明确边界。你适合稳定回应，对方若只给模糊信号，你会更容易内耗。</p>
    <p><strong>相处建议：</strong>不要急着判断“是不是正缘”。先看三件事：是否主动沟通、是否兑现承诺、是否愿意一起解决问题。</p>
  `;
  $("#matchResult").innerHTML = html;
  $("#matchResult").classList.remove("hidden");
}

function renderHistory() {
  const list = $("#historyList");
  if (!state.history.length) {
    list.innerHTML = `<article class="history-item"><h3>还没有记录</h3><p>保存今日运势、命盘、塔罗或合盘后会出现在这里。</p></article>`;
    return;
  }
  list.innerHTML = state.history
    .map((item) => `<article class="history-item"><small>${item.type} · ${item.createdAt}</small><h3>${item.title}</h3><p>${item.content.replace(/<[^>]*>/g, "").slice(0, 92)}...</p></article>`)
    .join("");
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-target]");
  if (target) navigate(target.dataset.target);

  const action = event.target.closest("[data-action]")?.dataset.action;
  if (!action) return;
  if (action === "askDaily") {
    navigate("chat");
    $("#chatInput").value = "请帮我详细解读一下今日运势。";
  }
  if (action === "saveDaily") {
    saveHistory("今日运势", $("#dailyKeyword").textContent, $("#dailySummary").textContent);
    toast("已保存到历史记录");
  }
  if (action === "saveProfile" && state.profile) {
    const report = buildProfileReport(state.profile);
    saveHistory("命盘", report.title, report.html);
    toast("命盘已保存");
  }
  if (action === "resetProfile") {
    state.profile = null;
    storage.set("lingxi_profile", null);
    $("#profileForm").reset();
    $("#profileReport").classList.add("hidden");
    renderDaily();
    toast("资料已重置");
  }
  if (action === "clearChat") {
    state.chat = [];
    storage.set("lingxi_chat", state.chat);
    renderChat();
  }
  if (action === "drawTarot") drawTarot();
  if (action === "saveTarot") {
    saveHistory("塔罗", $("#tarotResult h3").textContent, latestTarotHtml || $("#tarotResult").innerHTML);
    toast("塔罗结果已保存");
  }
  if (action === "saveMatch") {
    saveHistory("合盘", $("#matchResult h3").textContent, $("#matchResult").innerHTML);
    toast("合盘结果已保存");
  }
  if (action === "clearHistory") {
    state.history = [];
    storage.set("lingxi_history", state.history);
    renderHistory();
    toast("历史已清空");
  }
});

$$("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    $("#chatInput").value = button.dataset.prompt;
  });
});

$("#profileForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  state.profile = {
    nickname: form.nickname.value.trim(),
    birthDate: readDate("birth"),
    birthTime: form.birthTime.value,
    focus: form.focus.value,
  };
  storage.set("lingxi_profile", state.profile);
  renderProfileForm();
  renderDaily();
  toast("命盘已生成");
});

$("#chatForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#chatInput");
  const question = input.value.trim();
  if (!question) return;
  state.chat.push({ role: "user", content: question });
  state.chat.push({ role: "ai", content: aiReply(question) });
  input.value = "";
  renderChat();
  saveHistory("AI 咨询", question, state.chat[state.chat.length - 1].content);
});

$("#matchForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  renderMatch({
    targetName: form.targetName.value.trim(),
    targetBirth: readDate("target"),
    relation: form.relation.value,
  });
});

setupDatePicker("birth", state.profile?.birthDate);
setupDatePicker("target", null);
renderDaily();
renderProfileForm();
renderChat();
