/* =========================================================
   金脈鑑定 LP  ─  アプリ本体
   ========================================================= */
(function () {
  "use strict";

  const CFG = window.KINMYAKU_CONFIG;
  const DATA = window.KINMYAKU_DATA;

  /* ------------------------------------------------------------------
     状態
  ------------------------------------------------------------------ */
  const state = {
    birth: { y: null, m: null, d: null },
    lifePath: null,
    qIndex: 0,
    scores: { earn: 0, receive: 0, spend: 0, keep: 0, lack: 0 },
    result: null, // { blockKey, block, type }
  };

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  /* ==================================================================
     星空パーティクル背景
  ================================================================== */
  function initStarfield() {
    const canvas = $("#starfield");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w, h, stars, particles, raf;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function resize() {
      w = canvas.width = window.innerWidth * devicePixelRatio;
      h = canvas.height = window.innerHeight * devicePixelRatio;
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";
      build();
    }

    function build() {
      const starCount = Math.min(160, Math.floor((w * h) / 14000));
      stars = Array.from({ length: starCount }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (Math.random() * 1.4 + 0.3) * devicePixelRatio,
        tw: Math.random() * Math.PI * 2,
        sp: Math.random() * 0.02 + 0.004,
      }));
      const pCount = Math.min(34, Math.floor((w * h) / 60000));
      particles = Array.from({ length: pCount }, () => spawnParticle());
    }

    function spawnParticle() {
      return {
        x: Math.random() * w,
        y: h + Math.random() * h * 0.4,
        r: (Math.random() * 2 + 1) * devicePixelRatio,
        vy: -(Math.random() * 0.25 + 0.08) * devicePixelRatio,
        drift: (Math.random() - 0.5) * 0.18 * devicePixelRatio,
        a: Math.random() * 0.5 + 0.2,
      };
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      // 星
      for (const s of stars) {
        s.tw += s.sp;
        const alpha = 0.4 + Math.sin(s.tw) * 0.35;
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 250, 235, ${Math.max(0, alpha)})`;
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 金の粒子
      for (const p of particles) {
        p.y += p.vy;
        p.x += p.drift;
        if (p.y < -10 || p.x < -10 || p.x > w + 10) Object.assign(p, spawnParticle());
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        grad.addColorStop(0, `rgba(243, 223, 163, ${p.a})`);
        grad.addColorStop(1, "rgba(243, 223, 163, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });
    if (!reduce) draw();
    else {
      // 静止描画
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,250,235,0.6)";
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ==================================================================
     数秘術：生年月日 → 運命数（ライフパスナンバー）
  ================================================================== */
  function sumDigits(n) {
    return String(n).split("").reduce((a, d) => a + parseInt(d, 10), 0);
  }
  function calcLifePath(y, m, d) {
    let sum = sumDigits(y) + sumDigits(m) + sumDigits(d);
    while (sum > 9 && sum !== 11 && sum !== 22 && sum !== 33) sum = sumDigits(sum);
    return sum;
  }

  /* ==================================================================
     ステップ制御
  ================================================================== */
  function showStep(name) {
    $$(".step").forEach((el) => el.classList.toggle("is-active", el.dataset.step === name));
    // ステージ上端へスクロール（intro以外）
    if (name !== "intro") {
      const stage = $("#shindan");
      const top = stage.getBoundingClientRect().top + window.scrollY - 70;
      window.scrollTo({ top, behavior: "smooth" });
    }
  }

  /* ---------- 生年月日セレクト初期化 ---------- */
  function initBirthSelects() {
    const yEl = $("#birthYear"), mEl = $("#birthMonth"), dEl = $("#birthDay");
    const now = new Date().getFullYear();
    yEl.innerHTML = '<option value="">----</option>';
    for (let y = now; y >= 1940; y--) yEl.insertAdjacentHTML("beforeend", `<option value="${y}">${y}</option>`);
    mEl.innerHTML = '<option value="">--</option>';
    for (let m = 1; m <= 12; m++) mEl.insertAdjacentHTML("beforeend", `<option value="${m}">${m}</option>`);
    dEl.innerHTML = '<option value="">--</option>';
    for (let d = 1; d <= 31; d++) dEl.insertAdjacentHTML("beforeend", `<option value="${d}">${d}</option>`);
  }

  /* ---------- 質問描画 ---------- */
  function renderQuestion() {
    const q = DATA.questions[state.qIndex];
    const total = DATA.questions.length;
    $("#qEyebrow").textContent = `STEP ${state.qIndex + 2} / 4`;
    $("#qTitle").innerHTML = q.title;
    $("#qProgress").style.width = `${((state.qIndex + 2) / 4) * 100}%`;

    const wrap = $("#qOptions");
    wrap.innerHTML = "";
    q.options.forEach((opt, i) => {
      const btn = document.createElement("button");
      btn.className = "option";
      btn.type = "button";
      btn.innerHTML = opt.label;
      btn.addEventListener("click", () => selectOption(i, btn));
      wrap.appendChild(btn);
    });
  }

  function selectOption(i, btn) {
    $$(".option").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    const opt = DATA.questions[state.qIndex].options[i];
    for (const [k, v] of Object.entries(opt.scores)) state.scores[k] += v;

    setTimeout(() => {
      if (state.qIndex < DATA.questions.length - 1) {
        state.qIndex++;
        renderQuestion();
      } else {
        runLoading();
      }
    }, 280);
  }

  /* ---------- 結果判定 ---------- */
  function decideResult() {
    const type = DATA.lifePathTypes[state.lifePath] || DATA.lifePathTypes[9];
    // 最高得点のブロックを選ぶ。引き分けは運命数のdefaultBlockを優先
    let best = null, max = -1;
    const order = ["earn", "receive", "spend", "keep", "lack"];
    for (const key of order) {
      const v = state.scores[key];
      if (v > max) { max = v; best = key; }
    }
    // 同点に default が含まれていれば default 優先
    if (state.scores[type.defaultBlock] === max) best = type.defaultBlock;

    state.result = { blockKey: best, block: DATA.blocks[best], type };
    return state.result;
  }

  /* ---------- 鑑定中アニメ ---------- */
  function runLoading() {
    showStep("loading");
    const msgs = [
      "生まれた日の金脈を解析中…",
      "お金の流れの“クセ”を読み取り中…",
      "あなたのブロックを特定中…",
    ];
    let i = 0;
    const txt = $("#loadingText");
    const timer = setInterval(() => {
      i = (i + 1) % msgs.length;
      txt.textContent = msgs[i];
    }, 850);

    setTimeout(() => {
      clearInterval(timer);
      renderResult();
      showStep("result");
    }, CFG.LOADING_MS || 2600);
  }

  /* ---------- 結果描画 ---------- */
  function fill(tpl, map) {
    return tpl.replace(/\{(\w+)\}/g, (_, k) => map[k] != null ? map[k] : "");
  }

  function renderResult() {
    const { block, type } = decideResult();
    $("#resultTypeName").textContent = `${type.name}（${type.reading}）`;
    $("#resultBlockName").textContent = block.name;
    $("#resultLifePath").textContent = `運命数 ${state.lifePath}`;
    $("#resultStar").textContent = type.trait;

    $("#resultSummary").textContent = block.summary;
    $("#resultLogic").textContent = block.logic;
    $("#resultStep").textContent = block.step;

    const map = { blockName: `「${block.name}」`, typeName: type.name };
    $("#resultTeaser").textContent = fill(DATA.teaserTemplate, map);
    $("#formLead").textContent = fill(DATA.formLeadTemplate, map);
    $("#thanksNote").textContent = fill(DATA.thanksNoteTemplate, map);
  }

  /* ==================================================================
     フォーム送信（ゴール：メール配信＋メルマガ＋クロージング）
  ================================================================== */
  function buildPayload() {
    const { block, type } = state.result;
    return {
      name: $("#fName").value.trim(),
      email: $("#fEmail").value.trim(),
      newsletter: $("#fNews").checked,
      birthDate: `${state.birth.y}-${String(state.birth.m).padStart(2, "0")}-${String(state.birth.d).padStart(2, "0")}`,
      lifePath: state.lifePath,
      lifePathType: type.name,
      blockKey: state.result.blockKey,
      blockName: block.name,
      scores: state.scores,
      source: "kinmyaku-lp",
      submittedAt: new Date().toISOString(),
    };
  }

  async function submitForm(e) {
    e.preventDefault();
    const errEl = $("#formError");
    errEl.hidden = true;

    const name = $("#fName").value.trim();
    const email = $("#fEmail").value.trim();
    const agree = $("#fAgree").checked;

    if (!name) return showFormError("お名前を入力してください。");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showFormError("メールアドレスの形式をご確認ください。");
    if (!agree) return showFormError("プライバシーの取り扱いへの同意が必要です。");

    const btn = $("#submitBtn");
    btn.disabled = true;
    btn.querySelector("span").textContent = "送信中…";

    const payload = buildPayload();

    try {
      if (CFG.ENDPOINT) {
        await fetch(CFG.ENDPOINT, {
          method: "POST",
          // GAS Web アプリは text/plain にするとプリフライト不要でCORSを回避できる
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });
      } else {
        // デモモード（ENDPOINT未設定）：送信は行わずログのみ
        console.log("[デモモード] 送信される予定のデータ:", payload);
        await new Promise((r) => setTimeout(r, 700));
      }
      showStep("thanks");
      // メルマガを別サービスで運用する場合、登録URLへ誘導
      if (payload.newsletter && CFG.NEWSLETTER_URL) {
        setTimeout(() => window.open(CFG.NEWSLETTER_URL, "_blank", "noopener"), 600);
      }
    } catch (err) {
      console.error(err);
      showFormError("送信に失敗しました。通信環境をご確認のうえ、もう一度お試しください。");
      btn.disabled = false;
      btn.querySelector("span").textContent = "鑑定結果を受け取る";
    }
  }

  function showFormError(msg) {
    const errEl = $("#formError");
    errEl.textContent = msg;
    errEl.hidden = false;
  }

  /* ==================================================================
     オファー表示の差し込み（config）
  ================================================================== */
  function applyOfferConfig() {
    if (CFG.OFFER?.title) $("#offerTitle").textContent = CFG.OFFER.title;
    if (CFG.OFFER?.price) $("#offerPrice").textContent = CFG.OFFER.price;
    if (CFG.OFFER?.url) {
      const offerBtn = document.querySelector(".offer-card .btn-secondary");
      if (offerBtn) {
        offerBtn.setAttribute("href", CFG.OFFER.url);
        offerBtn.setAttribute("target", "_blank");
        offerBtn.setAttribute("rel", "noopener");
        offerBtn.textContent = "詳しく見てみる";
      }
    }
  }

  /* ==================================================================
     スクロール演出
  ================================================================== */
  function initReveal() {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }),
      { threshold: 0.15 }
    );
    $$(".reveal").forEach((el) => io.observe(el));
  }

  /* ==================================================================
     イベント結線
  ================================================================== */
  function bindEvents() {
    document.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      if (!action) return;

      if (action === "start") showStep("birth");

      if (action === "birth-next") {
        const y = +$("#birthYear").value, m = +$("#birthMonth").value, d = +$("#birthDay").value;
        if (!y || !m || !d) { $("#birthError").hidden = false; return; }
        $("#birthError").hidden = true;
        state.birth = { y, m, d };
        state.lifePath = calcLifePath(y, m, d);
        state.qIndex = 0;
        state.scores = { earn: 0, receive: 0, spend: 0, keep: 0, lack: 0 };
        renderQuestion();
        showStep("questions");
      }

      if (action === "to-form") showStep("form");
    });

    $("#leadForm").addEventListener("submit", submitForm);
  }

  /* ==================================================================
     起動
  ================================================================== */
  document.addEventListener("DOMContentLoaded", () => {
    $("#year").textContent = new Date().getFullYear();
    initStarfield();
    initBirthSelects();
    applyOfferConfig();
    initReveal();
    bindEvents();
  });
})();
