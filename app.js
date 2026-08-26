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
  profile: storage.get("xinxiang_profile", null) || storage.get("lingxi_profile", null),
  history: storage.get("xinxiang_history", []) || storage.get("lingxi_history", []),
  chat: storage.get("xinxiang_chat", []) || storage.get("lingxi_chat", []),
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
    财务: "今天适合复盘支出和资源，不适合因为情绪做决定。",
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
  storage.set("xinxiang_history", state.history);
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
      <p><strong>情感模式：</strong>你在关系里重视稳定回应。若对方忽冷忽热，你容易反复确认对方怎么想，这会放大消耗。更适合你的关系，是有明确表达、节奏稳定、行动持续的人。</p>
      <p><strong>事业优势：</strong>你适合做需要判断、审美、沟通或长期积累的事情。近期不宜一次推翻所有计划，先从一个可见成果开始，会比等待完美时机更有帮助。</p>
      <p><strong>近期提醒：</strong>围绕${profile.focus}的问题，答案不会只来自外部信号。你需要把“我真正想要什么”和“我害怕失去什么”分开看。</p>
      <ul><li>给自己设置一个三天内能完成的小行动。</li><li>遇到含糊的人或事，先看行动稳定性。</li><li>保留感受，但不要把沉默误读成明确回应。</li></ul>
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
    state.chat = [{ role: "ai", content: "我是心向日签。你可以问感情、事业、财务或最近的状态，我会给你偏陪伴和自我觉察向的分析，也会尽量把建议落到现实行动上。" }];
  }
  messages.innerHTML = state.chat.map((msg) => `<div class="message ${msg.role}">${msg.content.replace(/\n/g, "<br>")}</div>`).join("");
  messages.scrollTop = messages.scrollHeight;
  storage.set("xinxiang_chat", state.chat);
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
  if (!response.ok) {
    const message = await response.json().catch(() => ({ error: `AI tarot request failed: ${response.status}` }));
    throw new Error(message.detail || message.error || `AI tarot request failed: ${response.status}`);
  }
  const data = await response.json();
  const reading = normalizeAiTarotText(data.reading);
  if (!reading) throw new Error("大模型没有返回有效解读");
  return reading;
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
    let errorMessage = "";
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      $("#tarotStatus").textContent = `牌已经落位，AI 正在解读中，已等待 ${seconds} 秒。`;
    }, 1000);
    try {
      $("#tarotStatus").textContent = "三张牌已经落位，AI 正在综合解读。";
      aiReading = await requestAiTarotReading(question, picked);
    } catch (error) {
      errorMessage = error.message || "大模型连接失败";
    } finally {
      clearInterval(timer);
    }
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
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
        <strong>AI 解读</strong>
        <p>${aiReading ? aiReading.replace(/\n/g, "<br>") : `大模型暂时没有返回结果，本次等待 ${elapsedSeconds} 秒后失败。错误信息：${errorMessage}`}</p>
      </div>
    `;
    $("#tarotResult").innerHTML = latestTarotHtml;
    $("#tarotResult").classList.remove("hidden");
    $("#tarotStatus").textContent = aiReading ? `三张牌已经落位，大模型用时 ${elapsedSeconds} 秒完成解读。` : `大模型请求失败，用时 ${elapsedSeconds} 秒。`;
    button.disabled = false;
    button.textContent = "重新洗牌";
  }, 1100);
}

function renderMatch(data) {
  const scoreValue = 62 + ((data.targetBirth.replaceAll("-", "").split("").reduce((a, n) => a + Number(n), 0) + daySeed()) % 31);
  const name = data.targetName || "TA";
  const html = `
    <div class="report-head"><span>关系建议</span><button class="ghost-btn small" data-action="saveMatch">保存</button></div>
    <h3>你和${name}的关系温度：${scoreValue}</h3>
    <p><strong>关系吸引：</strong>你们之间容易被彼此的不同点吸引，初期会有新鲜感，也容易因为表达节奏不同而产生误会。</p>
    <p><strong>沟通模式：</strong>${data.relation}关系里最关键的是明确边界。你适合稳定回应，对方若只给模糊信号，你会更容易内耗。</p>
    <p><strong>相处建议：</strong>不要急着给关系下最终判断。先看三件事：是否主动沟通、是否兑现承诺、是否愿意一起解决问题。</p>
  `;
  $("#matchResult").innerHTML = html;
  $("#matchResult").classList.remove("hidden");
}

function renderHistory() {
  const list = $("#historyList");
  if (!state.history.length) {
    list.innerHTML = `<article class="history-item"><h3>还没有记录</h3><p>保存心向卡、自我小记或关系建议后会出现在这里。</p></article>`;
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
    $("#chatInput").value = "请帮我详细解读一下今日心向。";
  }
  if (action === "saveDaily") {
    saveHistory("今日心向", $("#dailyKeyword").textContent, $("#dailySummary").textContent);
    toast("已保存到历史记录");
  }
  if (action === "saveProfile" && state.profile) {
    const report = buildProfileReport(state.profile);
    saveHistory("自我小记", report.title, report.html);
    toast("自我小记已保存");
  }
  if (action === "resetProfile") {
    state.profile = null;
    storage.set("xinxiang_profile", null);
    $("#profileForm").reset();
    $("#profileReport").classList.add("hidden");
    renderDaily();
    toast("资料已重置");
  }
  if (action === "clearChat") {
    state.chat = [];
    storage.set("xinxiang_chat", state.chat);
    renderChat();
  }
  if (action === "drawTarot") drawTarot();
  if (action === "saveTarot") {
    saveHistory("三张心向卡", $("#tarotResult h3").textContent, latestTarotHtml || $("#tarotResult").innerHTML);
    toast("心向卡已保存");
  }
  if (action === "saveMatch") {
    saveHistory("关系小记", $("#matchResult h3").textContent, $("#matchResult").innerHTML);
    toast("关系建议已保存");
  }
  if (action === "clearHistory") {
    state.history = [];
    storage.set("xinxiang_history", state.history);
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
  storage.set("xinxiang_profile", state.profile);
  renderProfileForm();
  renderDaily();
  toast("自我小记已生成");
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
