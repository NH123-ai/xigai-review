(function () {
  "use strict";

  var DATA = window.QUESTION_BANK;
  if (!DATA) {
    console.error("QUESTION_BANK 未加载");
    return;
  }

  var QUESTIONS = DATA.questions;
  var CHAPTERS = DATA.chapters;
  var TYPES = DATA.types;
  var OBJECTIVE = { single: true, multi: true };
  var TYPE_ORDER = ["single", "multi", "short", "essay"];
  var TYPE_BADGE = {
    single: "单选",
    multi: "多选",
    short: "简答",
    essay: "论述"
  };
  var LS_KEY = "xigai-review-v1";
  var PAGE_SIZE = 20;

  var INLINE_QUIZ = {
    obj: {
      title: "客观题 · 当堂检测",
      desc: "先独立作答，再点击确定；做错或易混的题目可手动加入错题本。"
    },
    subj: {
      title: "主观题 · 简答与论述",
      desc: "先回忆要点、组织语言，再点击显示答案自行核对。"
    }
  };

  var HIGHLIGHT_TERMS = [
    "习近平新时代中国特色社会主义思想", "两个确立", "两个结合", "四个自信", "四个意识", "两个维护",
    "十个明确", "十四个坚持", "六个必须坚持", "十三个方面成就", "五位一体", "四个全面",
    "最本质的特征", "最大优势", "最高政治领导力量", "最高原则", "根本保证", "生命线", "幸福线",
    "根本工作路线", "总目标", "总抓手", "首要任务", "关键一招", "战略基点", "本质要求", "重要特征",
    "显著标志", "根本遵循", "行动指南", "根本目的", "根本性建设", "基础性建设", "治本之策", "第二个答案",
    "全过程人民民主", "共同富裕", "新发展理念", "新发展格局", "高质量发展", "总体国家安全观",
    "人类命运共同体", "一带一路", "全球发展倡议", "全球安全倡议", "全球文明倡议", "全球治理倡议",
    "教育优先发展", "科技自立自强", "人才引领驱动", "两个毫不动摇", "三次分配", "枫桥经验",
    "听党指挥", "能打胜仗", "作风优良", "战斗力", "军委主席负责制", "一国两制", "九二共识",
    "爱国者治港", "爱国者治澳", "中央全面管治权", "高度自治权", "和平统一", "共同富裕",
    "自我革命", "全面从严治党", "政治建设", "思想建设", "组织建设", "作风建设", "纪律建设",
    "不敢腐", "不能腐", "不想腐", "伟大建党精神", "核心价值观", "意识形态", "文化自信",
    "历史方位", "主要矛盾", "新发展阶段", "乡村振兴", "区域协调发展", "实体经济", "科教兴国",
    "人才强国", "创新驱动发展", "人民安全", "政治安全", "经济安全", "新安全格局", "新发展格局",
    "强军目标", "建军一百年奋斗目标", "人民战争", "独立自主的和平外交政策", "新型国际关系",
    "全人类共同价值", "共商共建共享", "和平发展道路", "总体战", "底线思维"
  ];

  var CHAPTER_SHORT = {
    "0": "导论",
    "1": "新时代坚持和发展中国特色社会主义",
    "2": "中国式现代化",
    "3": "坚持党的全面领导",
    "4": "坚持以人民为中心",
    "5": "全面深化改革开放",
    "6": "推动高质量发展",
    "7": "教育、科技、人才战略",
    "8": "发展全过程人民民主",
    "9": "全面依法治国",
    "10": "建设社会主义文化强国",
    "11": "保障和改善民生",
    "12": "建设社会主义生态文明",
    "13": "维护和塑造国家安全",
    "14": "国防和军队现代化",
    "15": "“一国两制”与祖国统一",
    "16": "中国特色大国外交",
    "17": "全面从严治党"
  };

  var SECTION_LABELS = {
    home: "复习首页",
    bank: "全题库",
    sprint: "考前速记"
  };
  Object.keys(CHAPTER_SHORT).forEach(function (key) {
    SECTION_LABELS["ch" + key] =
      Number(key) === 0 ? "导论" : "第" + key + "章 · " + CHAPTER_SHORT[key];
  });

  var byId = new Map();
  QUESTIONS.forEach(function (q) {
    byId.set(q.id, q);
    var answerText = Array.isArray(q.answer) ? q.answer.join(" ") : q.answer || "";
    var optionText = q.options ? Object.values(q.options).join(" ") : "";
    q.__search = [
      q.stem,
      optionText,
      answerText,
      q.explanation || "",
      q.source || "",
      CHAPTERS[q.chapter] || ""
    ]
      .join(" ")
      .toLowerCase();
  });

  var state = loadState();
  var redoAnswers = {};
  var redoQuestions = [];
  var instanceSeq = 0;
  var toastTimer = null;
  var searchTimer = null;
  var bankState = { type: "all", chapter: "all", status: "all", query: "", page: 1 };
  var els = {};

  function defaultState() {
    return { answers: {}, wrong: [] };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      var clean = defaultState();
      if (parsed && parsed.answers && typeof parsed.answers === "object") {
        clean.answers = parsed.answers;
      }
      if (parsed && Array.isArray(parsed.wrong)) {
        clean.wrong = parsed.wrong.filter(function (id) {
          return byId.has(id);
        });
      }
      clean.wrong = Array.from(new Set(clean.wrong));
      return clean;
    } catch (err) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (err) {
      /* localStorage may be unavailable; the session still works in memory. */
    }
  }

  function stateFor(context) {
    return context === "redo" ? redoAnswers : state.answers;
  }

  function attrsFor(context, id) {
    return stateFor(context)[id] || {};
  }

  function isObjective(q) {
    return !!OBJECTIVE[q.type];
  }

  function answerKey(q) {
    if (q.type === "judgment") return q.answer ? "T" : "F";
    return q.answer;
  }

  function answerKeys(q) {
    return String(answerKey(q)).split("");
  }

  function optionEntries(q) {
    if (q.type === "judgment") {
      return [
        ["T", "正确"],
        ["F", "错误"]
      ];
    }
    return Object.keys(q.options || {}).map(function (key) {
      return [key, q.options[key]];
    });
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  var HIGHLIGHT_PATTERN = (function () {
    var terms = Array.from(new Set(HIGHLIGHT_TERMS)).sort(function (a, b) {
      return b.length - a.length;
    });
    return new RegExp(
      terms
        .map(function (term) {
          return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        })
        .join("|"),
      "g"
    );
  })();

  function highlightText(value) {
    var escaped = escapeHtml(value);
    if (!HIGHLIGHT_TERMS.length) return escaped;
    return escaped.replace(HIGHLIGHT_PATTERN, function (match) {
      return '<span class="key">' + match + "</span>";
    });
  }

  function isDone(q, context) {
    var attrs = attrsFor(context, q.id);
    return isObjective(q) ? !!attrs.submitted : !!attrs.revealed;
  }

  function isCorrect(q, context) {
    var attrs = attrsFor(context, q.id);
    if (!isObjective(q) || !attrs.submitted) return false;
    var selected = Array.isArray(attrs.selected) ? attrs.selected.slice().sort() : [];
    return selected.join("") === answerKeys(q).sort().join("");
  }

  function formatChoice(q, keys) {
    if (!Array.isArray(keys)) keys = keys ? [keys] : [];
    if (!keys.length) return "未选择";
    if (q.type === "judgment") {
      return keys
        .map(function (key) {
          return key === "T" ? "正确" : key === "F" ? "错误" : key;
        })
        .join("；");
    }
    return keys
      .sort()
      .map(function (key) {
        return key + ". " + (q.options[key] || "");
      })
      .join("；");
  }

  function renderAnswerBody(q) {
    return (q.answer || [])
      .map(function (paragraph) {
        var clue = paragraph.indexOf("答题线索") === 0 ? " clue" : "";
        return '<p class="' + clue.trim() + '">' + highlightText(paragraph) + "</p>";
      })
      .join("");
  }

  function feedbackNote(q, context, correct) {
    if (correct) {
      return context === "redo"
        ? "答对了，可点击右上角「错题本」移出"
        : "理解解析，再巩固一次";
    }
    return q.type === "multi"
      ? "多选、少选、错选均判错"
      : "对照正确答案与解析，记住表述";
  }

  function renderQuestion(q, context, options) {
    options = options || {};
    var attrs = attrsFor(context, q.id);
    var collected = state.wrong.indexOf(q.id) !== -1;
    var selected = Array.isArray(attrs.selected) ? attrs.selected : [];
    var uid = ++instanceSeq;
    var submitted = isObjective(q) && !!attrs.submitted;
    var revealed = !isObjective(q) && !!attrs.revealed;
    var correct = submitted ? isCorrect(q, context) : false;
    var stateName = submitted ? (correct ? "correct" : "wrong") : "idle";
    var body = "";

    if (isObjective(q)) {
      var correctKeys = answerKeys(q);
      var optionHtml = optionEntries(q)
        .map(function (entry) {
          var key = entry[0];
          var text = entry[1];
          var isCorrectKey = correctKeys.indexOf(key) !== -1;
          var classes = "opt";
          if (selected.indexOf(key) !== -1) classes += " is-selected";
          if (submitted && isCorrectKey) classes += " is-answer";
          if (submitted && selected.indexOf(key) !== -1 && !isCorrectKey) {
            classes += " is-wrong-choice";
          }
          var tag = "";
          if (submitted) {
            if (isCorrectKey && selected.indexOf(key) !== -1) {
              tag = '<span class="opt-tag">你的选择</span>';
            } else if (isCorrectKey) {
              tag = '<span class="opt-tag">正确答案</span>';
            } else if (selected.indexOf(key) !== -1) {
              tag = '<span class="opt-tag">你的选择</span>';
            }
          }
          var displayKey =
            q.type === "judgment" ? (key === "T" ? "√" : "×") : key;
          return (
            '<label class="' +
            classes +
            '" data-opt-key="' +
            key +
            '">' +
            '<input type="' +
            (q.type === "multi" ? "checkbox" : "radio") +
            '" name="q-' +
            uid +
            '" value="' +
            key +
            '"' +
            (selected.indexOf(key) !== -1 ? " checked" : "") +
            (submitted ? " disabled" : "") +
            ">" +
            '<span class="opt-letter">' +
            escapeHtml(displayKey) +
            "</span>" +
            '<span class="opt-text">' +
            escapeHtml(text) +
            "</span>" +
            tag +
            "</label>"
          );
        })
        .join("");

      body +=
        '<fieldset class="q-options"><legend class="sr-only">选择答案</legend>' +
        optionHtml +
        "</fieldset>";

      if (!submitted) {
        body +=
          '<div class="q-actions">' +
          '<button type="button" class="btn btn-primary" data-action="submit"' +
          (selected.length ? "" : " disabled") +
          ">确定</button>" +
          '<span class="q-hint">' +
          (q.type === "multi" ? "多选、少选、错选均判错" : "选择后点击确定，立即校对") +
          "</span></div>";
      } else {
        body +=
          '<div class="q-feedback" role="status" tabindex="-1" data-result="' +
          (correct ? "correct" : "wrong") +
          '">' +
          '<p class="feedback-title" data-result="' +
          (correct ? "correct" : "wrong") +
          '">' +
          '<span class="feedback-icon">' +
          (correct ? "✓" : "×") +
          "</span>" +
          (correct ? "回答正确" : "回答错误") +
          '<span class="feedback-note">' +
          escapeHtml(feedbackNote(q, context, correct)) +
          "</span></p>" +
          '<dl class="answer-grid">' +
          "<div><dt>用户答案</dt><dd>" +
          escapeHtml(formatChoice(q, selected)) +
          "</dd></div>" +
          "<div><dt>标准答案</dt><dd>" +
          escapeHtml(formatChoice(q, answerKeys(q))) +
          "</dd></div>" +
          "</dl>" +
          '<p class="feedback-explain"><strong>答案解析：</strong>' +
          highlightText(q.explanation || "") +
          "</p>" +
          '<button type="button" class="btn btn-link" data-action="retry">重做本题</button>' +
          "</div>";
      }
    } else {
      body +=
        '<div class="q-actions">' +
        '<button type="button" class="btn btn-primary" data-action="reveal"' +
        (revealed ? " disabled" : "") +
        ">" +
        (revealed ? "已显示答案" : "显示答案") +
        "</button>" +
        '<span class="q-hint">先自己作答，再点击核对</span>' +
        "</div>" +
        '<div class="q-answer"' +
        (revealed ? "" : " hidden") +
        '><span class="answer-label">参考答案</span><div class="answer-body">' +
        renderAnswerBody(q) +
        "</div></div>";
    }

    return (
      '<article class="q-card" data-qid="' +
      q.id +
      '" data-ctx="' +
      context +
      '" data-state="' +
      stateName +
      '" data-show-source="' +
      (options.showSource ? "true" : "false") +
      '">' +
      '<div class="q-head">' +
      '<span class="q-type q-type--' +
      q.type +
      '">' +
      escapeHtml(TYPE_BADGE[q.type] || TYPES[q.type] || q.type) +
      "</span>" +
      '<span class="q-chapter">' +
      escapeHtml(CHAPTERS[q.chapter] || "") +
      "</span>" +
      '<span class="q-spacer"></span>' +
      (options.showSource && q.source
        ? '<span class="q-source">' + escapeHtml(q.source) + "</span>"
        : "") +
      '<button type="button" class="q-wrong-btn" data-action="wrong" aria-pressed="' +
      (collected ? "true" : "false") +
      '" title="' +
      (collected ? "点击移出错题本" : "点击加入错题本") +
      '">' +
      (collected ? "已加入错题本" : "加入错题本") +
      "</button>" +
      "</div>" +
      '<p class="q-stem">' +
      escapeHtml(q.stem) +
      "</p>" +
      body +
      "</article>"
    );
  }

  function replaceCard(oldCard, q, context) {
    var wrap = document.createElement("div");
    wrap.innerHTML = renderQuestion(q, context, {
      showSource: oldCard.dataset.showSource === "true"
    }).trim();
    var next = wrap.firstElementChild;
    oldCard.replaceWith(next);
    return next;
  }

  function refreshQuestionCards(qid, context) {
    var cards = Array.from(
      document.querySelectorAll(
        '.q-card[data-qid="' + qid + '"][data-ctx="' + context + '"]'
      )
    );
    var q = byId.get(qid);
    if (!q) return;
    cards.forEach(function (card) {
      replaceCard(card, q, context);
    });
    focusVisibleFeedback(qid, context);
  }

  function focusVisibleFeedback(qid, context) {
    var cards = Array.from(
      document.querySelectorAll(
        '.q-card[data-qid="' + qid + '"][data-ctx="' + context + '"]'
      )
    );
    var visible = cards.find(function (card) {
      var rect = card.getBoundingClientRect();
      return rect.bottom > 80 && rect.top < window.innerHeight - 40;
    });
    if (!visible) return;
    var target = visible.querySelector(".q-feedback");
    if (target && typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
  }

  function selectedFromCard(card) {
    return Array.from(card.querySelectorAll("input:checked"))
      .map(function (input) {
        return input.value;
      })
      .sort();
  }

  function syncSubmitButton(card, q) {
    var button = card.querySelector('[data-action="submit"]');
    if (button) {
      button.disabled = selectedFromCard(card).length === 0;
    }
  }

  function setSelectionUI(card, q) {
    var selected = selectedFromCard(card);
    card.querySelectorAll(".opt").forEach(function (opt) {
      opt.classList.toggle("is-selected", selected.indexOf(opt.dataset.optKey) !== -1);
    });
    syncSubmitButton(card, q);
  }

  function submitCard(card) {
    var qid = card.dataset.qid;
    var context = card.dataset.ctx;
    var q = byId.get(qid);
    if (!q) return;
    var store = stateFor(context);
    var attrs = store[qid] || {};
    var selected = selectedFromCard(card);
    if (!selected.length) {
      showToast("请先选择答案");
      return;
    }
    attrs.selected = selected;
    attrs.submitted = true;
    attrs.correct = selected.slice().sort().join("") === answerKeys(q).sort().join("");
    delete attrs.revealed;
    store[qid] = attrs;
    if (context === "main") saveState();
    refreshQuestionCards(qid, context);
    if (context === "redo") updateRedoProgress();
    updateProgress();
  }

  function revealCard(card) {
    var qid = card.dataset.qid;
    var context = card.dataset.ctx;
    var store = stateFor(context);
    var attrs = store[qid] || {};
    attrs.revealed = true;
    delete attrs.submitted;
    store[qid] = attrs;
    if (context === "main") saveState();
    refreshQuestionCards(qid, context);
    if (context === "redo") updateRedoProgress();
    updateProgress();
  }

  function retryCard(card) {
    var qid = card.dataset.qid;
    var context = card.dataset.ctx;
    var store = stateFor(context);
    delete store[qid];
    if (context === "main") saveState();
    refreshQuestionCards(qid, context);
    if (context === "redo") updateRedoProgress();
    updateProgress();
  }

  function toggleWrong(qid, expected) {
    var present = state.wrong.indexOf(qid) !== -1;
    if (present) {
      if (expected === true) return;
      state.wrong = state.wrong.filter(function (id) {
        return id !== qid;
      });
      showToast("已移出错题本");
    } else {
      if (expected === false) return;
      state.wrong.push(qid);
      showToast("已加入错题本");
    }
    saveState();
    syncWrongButtons();
    updateProgress();
    if (els.wrongDialog && els.wrongDialog.open) renderWrongbook();
  }

  function syncWrongButtons() {
    document.querySelectorAll(".q-wrong-btn").forEach(function (button) {
      var card = button.closest(".q-card");
      if (!card) return;
      var collected = state.wrong.indexOf(card.dataset.qid) !== -1;
      button.setAttribute("aria-pressed", collected ? "true" : "false");
      button.textContent = collected ? "已加入错题本" : "加入错题本";
      button.title = collected ? "点击移出错题本" : "点击加入错题本";
    });
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("is-visible");
    }, 1900);
  }

  function updateProgress() {
    var done = 0;
    var objectiveAttempted = 0;
    var objectiveCorrect = 0;
    var chapterDone = {};
    var chapterTotal = {};

    Object.keys(CHAPTERS).forEach(function (chapter) {
      chapterDone[chapter] = 0;
      chapterTotal[chapter] = 0;
    });

    QUESTIONS.forEach(function (q) {
      chapterTotal[q.chapter] += 1;
      var doneHere = isDone(q, "main");
      if (doneHere) {
        done += 1;
        chapterDone[q.chapter] += 1;
      }
      if (isObjective(q)) {
        var attrs = attrsFor("main", q.id);
        if (attrs.submitted) {
          objectiveAttempted += 1;
          if (isCorrect(q, "main")) objectiveCorrect += 1;
        }
      }
    });

    var total = QUESTIONS.length;
    var pct = total ? (done / total) * 100 : 0;
    var accuracy = objectiveAttempted
      ? Math.round((objectiveCorrect / objectiveAttempted) * 100) + "%"
      : "—";

    setText("statDone", done);
    setText("statAccuracy", accuracy);
    setText("statWrong", state.wrong.length);
    setText("homeProgressText", "已练 " + done + " / " + total);
    setText("sideProgressText", "已练 " + done + " / " + total);
    setText("topProgress", "进度 " + done + " / " + total);

    setWidth("homeProgressFill", pct);
    setWidth("sideProgressFill", pct);

    Object.keys(CHAPTERS).forEach(function (chapter) {
      var row = document.querySelector(
        '[data-chapter-progress="' + chapter + '"]'
      );
      if (row) {
        var bar = row.querySelector(".bar span");
        var num = row.querySelector(".num");
        var current = chapterDone[chapter];
        var chapterMax = chapterTotal[chapter];
        if (bar) bar.style.width = (chapterMax ? (current / chapterMax) * 100 : 0) + "%";
        if (num) num.textContent = current + "/" + chapterMax;
      }
      var navCount = document.querySelector('[data-nav-count="' + chapter + '"]');
      if (navCount) navCount.textContent = chapterDone[chapter] + "/" + chapterTotal[chapter];
    });

    updateWrongCounts();
  }

  function updateWrongCounts() {
    var count = state.wrong.length;
    document.querySelectorAll(".js-wb-count").forEach(function (node) {
      node.textContent = count;
    });
  }

  function setText(id, value) {
    var node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  function setWidth(id, pct) {
    var node = document.getElementById(id);
    if (node) node.style.width = Math.max(0, Math.min(100, pct)) + "%";
  }

  function renderInlineQuizzes() {
    document.querySelectorAll("[data-inline-quiz]").forEach(function (host) {
      var match = /^ch(\d+)-(obj|subj)$/.exec(host.dataset.inlineQuiz || "");
      if (!match) return;
      var chapter = Number(match[1]);
      var kind = match[2];
      var config = INLINE_QUIZ[kind];
      var qs = QUESTIONS.filter(function (q) {
        if (q.chapter !== chapter) return false;
        return kind === "obj" ? isObjective(q) : !isObjective(q);
      });
      host.innerHTML =
        '<div class="quiz-shell">' +
        '<div class="quiz-shell-head">' +
        '<div><p class="eyebrow">CHECKPOINT</p><h3>' +
        escapeHtml(config.title) +
        '</h3><p class="quiz-desc">' +
        escapeHtml(config.desc) +
        "</p></div>" +
        '<span class="quiz-shell-count">共 ' +
        qs.length +
        " 题</span>" +
        "</div>" +
        '<div class="quiz-list">' +
        qs
          .map(function (q) {
            return renderQuestion(q, "main", { showSource: false });
          })
          .join("") +
        "</div>" +
        "</div>";
    });
  }

  function renderBankTypeCounts() {
    document.querySelectorAll("[data-bank-type]").forEach(function (button) {
      var type = button.dataset.bankType;
      var count =
        type === "all"
          ? QUESTIONS.length
          : QUESTIONS.filter(function (q) {
              return q.type === type;
            }).length;
      var badge = button.querySelector(".tab-count");
      if (badge) badge.textContent = String(count);
    });
  }

  function initBankFilters() {
    if (!els.bankChapter) return;
    Object.keys(CHAPTERS).forEach(function (chapter) {
      var option = document.createElement("option");
      option.value = chapter;
      option.textContent = CHAPTERS[chapter];
      els.bankChapter.appendChild(option);
    });
  }

  function filteredBankQuestions() {
    var query = bankState.query.trim().toLowerCase();
    var terms = query ? query.split(/\s+/).filter(Boolean) : [];
    return QUESTIONS.filter(function (q) {
      if (bankState.type !== "all" && q.type !== bankState.type) return false;
      if (bankState.chapter !== "all" && String(q.chapter) !== bankState.chapter) return false;
      if (bankState.status !== "all") {
        var attrs = attrsFor("main", q.id);
        if (bankState.status === "todo" && isDone(q, "main")) return false;
        if (bankState.status === "correct" && (!isObjective(q) || !attrs.submitted || !isCorrect(q, "main"))) {
          return false;
        }
        if (bankState.status === "wrong" && (!isObjective(q) || !attrs.submitted || isCorrect(q, "main"))) {
          return false;
        }
        if (bankState.status === "collected" && state.wrong.indexOf(q.id) === -1) return false;
      }
      if (terms.length) {
        var haystack = q.__search || "";
        for (var i = 0; i < terms.length; i += 1) {
          if (haystack.indexOf(terms[i]) === -1) return false;
        }
      }
      return true;
    });
  }

  function renderBank() {
    if (!els.bankList) return;
    var filtered = filteredBankQuestions();
    var totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (bankState.page > totalPages) bankState.page = totalPages;
    if (bankState.page < 1) bankState.page = 1;
    var start = (bankState.page - 1) * PAGE_SIZE;
    var pageItems = filtered.slice(start, start + PAGE_SIZE);

    if (els.bankSummary) {
      els.bankSummary.innerHTML =
        "<span>当前匹配 <strong>" +
        filtered.length +
        "</strong> 题 · 题库共 " +
        QUESTIONS.length +
        " 题</span><span>第 " +
        (filtered.length ? start + 1 : 0) +
        "–" +
        (filtered.length ? start + pageItems.length : 0) +
        " 题，每页 " +
        PAGE_SIZE +
        " 题</span>";
    }

    if (!filtered.length) {
      els.bankList.innerHTML =
        '<div class="empty-state"><strong>没有符合条件的题目</strong>换一个题型、章节或状态试试。</div>';
    } else {
      els.bankList.innerHTML = pageItems
        .map(function (q) {
          return renderQuestion(q, "main", { showSource: true });
        })
        .join("");
    }

    if (els.bankPagination) {
      els.bankPagination.innerHTML =
        '<button type="button" data-action="bank-prev"' +
        (bankState.page <= 1 ? " disabled" : "") +
        ">上一页</button>" +
        '<span class="page-status">第 ' +
        bankState.page +
        " / " +
        totalPages +
        " 页</span>" +
        '<button type="button" data-action="bank-next"' +
        (bankState.page >= totalPages ? " disabled" : "") +
        ">下一页</button>";
    }

    document.querySelectorAll("[data-bank-type]").forEach(function (button) {
      var active = button.dataset.bankType === bankState.type;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function syncBankFilterInputs() {
    if (els.bankChapter) els.bankChapter.value = bankState.chapter;
    if (els.bankStatus) els.bankStatus.value = bankState.status;
    if (els.bankSearch) els.bankSearch.value = bankState.query;
  }

  function renderWrongbook() {
    if (!els.wbList) return;
    var total = state.wrong.length;
    if (els.wbSummary) {
      els.wbSummary.innerHTML = "已收藏 <strong>" + total + "</strong> 题";
    }
    var redoButton = els.wrongDialog.querySelector('[data-action="open-redo"]');
    if (redoButton) {
      redoButton.disabled = total === 0;
      redoButton.textContent = total ? "错题重做（" + total + "）" : "错题重做";
    }
    var clearButton = els.wrongDialog.querySelector('[data-action="wb-clear"]');
    if (clearButton) {
      clearButton.hidden = total === 0;
    }

    if (!total) {
      els.wbList.innerHTML =
        '<div class="wb-empty"><span class="big">错题本还是空的</span>' +
        "<p>做练习时，点击题目右上角的「加入错题本」，就能把题收进来。</p>" +
        '<button type="button" class="btn btn-primary" data-action="wb-go-bank">去题库挑题</button></div>';
      return;
    }

    els.wbList.innerHTML = state.wrong
      .map(function (id) {
        var q = byId.get(id);
        if (!q) return "";
        return (
          '<article class="wb-item" data-wb-qid="' +
          q.id +
          '">' +
          '<div class="wb-item-head">' +
          '<span class="q-type q-type--' +
          q.type +
          '">' +
          escapeHtml(TYPE_BADGE[q.type]) +
          "</span>" +
          '<span class="q-chapter">' +
          escapeHtml(CHAPTERS[q.chapter] || "") +
          "</span>" +
          '<button type="button" class="wb-remove" data-action="wb-remove">移出</button>' +
          "</div>" +
          '<p class="wb-stem">' +
          escapeHtml(q.stem) +
          "</p>" +
          '<details class="wb-detail"><summary>查看答案</summary>' +
          renderPreview(q) +
          "</details>" +
          "</article>"
        );
      })
      .join("");
  }

  function renderPreview(q) {
    var attrs = attrsFor("main", q.id);
    if (isObjective(q)) {
      var options = optionEntries(q)
        .map(function (entry) {
          var marker =
            q.type === "judgment" ? (entry[0] === "T" ? "√" : "×") : entry[0] + ".";
          return (
            "<span><b>" +
            marker +
            "</b> " +
            escapeHtml(entry[1]) +
            "</span>"
          );
        })
        .join("");
      var standard = formatChoice(q, answerKeys(q));
      var userAnswer = "";
      if (attrs.submitted) {
        var correct = isCorrect(q, "main");
        userAnswer =
          "<div><dt>用户答案</dt><dd>" +
          escapeHtml(formatChoice(q, attrs.selected || [])) +
          "（" +
          (correct ? "正确" : "错误") +
          "）</dd></div>";
      }
      return (
        '<div class="wb-options">' +
        options +
        "</div>" +
        '<dl class="answer-grid">' +
        userAnswer +
        "<div><dt>标准答案</dt><dd>" +
        escapeHtml(standard) +
        "</dd></div></dl>" +
        '<p class="feedback-explain"><strong>答案解析：</strong>' +
        highlightText(q.explanation || "") +
        "</p>"
      );
    }
    return '<div class="answer-body">' + renderAnswerBody(q) + "</div>";
  }

  function collectWrongQuestions() {
    return state.wrong
      .map(function (id) {
        return byId.get(id);
      })
      .filter(Boolean)
      .sort(function (a, b) {
        return (
          TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
          a.chapter - b.chapter ||
          a.id.localeCompare(b.id)
        );
      });
  }

  function openWrongbook() {
    if (!els.wrongDialog) return;
    if (document.body.classList.contains("sidebar-open")) closeSidebar();
    renderWrongbook();
    if (typeof els.wrongDialog.showModal === "function") {
      if (!els.wrongDialog.open) els.wrongDialog.showModal();
    } else {
      els.wrongDialog.setAttribute("open", "");
    }
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute("open");
    }
  }

  function openRedo() {
    var questions = collectWrongQuestions();
    if (!questions.length) {
      showToast("错题本还是空的");
      return;
    }
    if (els.wrongDialog && els.wrongDialog.open) closeDialog(els.wrongDialog);
    redoQuestions = questions;
    redoAnswers = {};
    renderRedoList();
    updateRedoProgress();
    if (!els.redoDialog.open) {
      if (typeof els.redoDialog.showModal === "function") els.redoDialog.showModal();
      else els.redoDialog.setAttribute("open", "");
    }
    if (els.redoBody) els.redoBody.scrollTop = 0;
  }

  function renderRedoList() {
    if (!els.redoList) return;
    els.redoList.innerHTML = redoQuestions
      .map(function (q) {
        return renderQuestion(q, "redo", { showSource: false });
      })
      .join("");
  }

  function updateRedoProgress() {
    if (!els.redoProgress) return;
    var total = redoQuestions.length;
    var done = 0;
    var objectiveTotal = 0;
    var objectiveCorrect = 0;
    redoQuestions.forEach(function (q) {
      var attrs = attrsFor("redo", q.id);
      if (isObjective(q)) {
        objectiveTotal += 1;
        if (attrs.submitted) {
          done += 1;
          if (isCorrect(q, "redo")) objectiveCorrect += 1;
        }
      } else if (attrs.revealed) {
        done += 1;
      }
    });
    els.redoProgress.innerHTML =
      "已答 <strong>" +
      done +
      "</strong> / " +
      total +
      (objectiveTotal
        ? " · 客观题答对 <strong>" + objectiveCorrect + "</strong> / " + objectiveTotal
        : "");
  }

  function resetToBank() {
    closeDialog(els.wrongDialog);
    var bank = document.getElementById("bank");
    if (bank) {
      history.replaceState(null, "", "#bank");
      bank.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }

  function closeSidebar() {
    document.body.classList.remove("sidebar-open", "no-scroll");
    if (els.menuBtn) els.menuBtn.setAttribute("aria-expanded", "false");
  }

  function initNavigation() {
    var links = Array.from(document.querySelectorAll("[data-section-link]"));
    var sections = links
      .map(function (link) {
        var id = link.dataset.sectionLink;
        return document.getElementById(id);
      })
      .filter(Boolean);
    var ticking = false;

    function update() {
      var y = window.scrollY + 150;
      var current = sections[0];
      sections.forEach(function (section) {
        var top = section.getBoundingClientRect().top + window.scrollY;
        if (top <= y) current = section;
      });
      var activeLink = null;
      links.forEach(function (link) {
        var active = current && link.dataset.sectionLink === current.id;
        link.classList.toggle("is-active", active);
        if (active) activeLink = link;
      });
      var tocBox = document.getElementById("toc");
      if (activeLink && tocBox) {
        var linkTop = activeLink.offsetTop;
        var viewTop = tocBox.scrollTop;
        var viewBottom = viewTop + tocBox.clientHeight;
        if (linkTop < viewTop || linkTop + activeLink.offsetHeight > viewBottom) {
          tocBox.scrollTop = Math.max(0, linkTop - 40);
        }
      }
      if (els.topbarTitle && current) {
        var label = SECTION_LABELS[current.id] || current.id;
        els.topbarTitle.textContent = label;
      }
      if (els.toTop) {
        els.toTop.classList.toggle("is-visible", window.scrollY > 620);
      }
      ticking = false;
    }

    function requestUpdate() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener(
      "resize",
      function () {
        if (window.innerWidth > 820) closeSidebar();
        requestUpdate();
      },
      { passive: true }
    );

    if (els.menuBtn) {
      els.menuBtn.addEventListener("click", function () {
        var open = document.body.classList.toggle("sidebar-open");
        document.body.classList.toggle("no-scroll", open);
        els.menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }
    if (els.mobileScrim) {
      els.mobileScrim.addEventListener("click", closeSidebar);
    }
    if (els.sidebarClose) {
      els.sidebarClose.addEventListener("click", closeSidebar);
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && document.body.classList.contains("sidebar-open")) {
        closeSidebar();
      }
    });
    document.addEventListener("click", function (event) {
      var anchor = event.target.closest('a[href^="#"]');
      if (anchor && document.body.classList.contains("sidebar-open")) {
        closeSidebar();
      }
    });
    update();
  }

  function initEvents() {
    document.addEventListener("change", function (event) {
      var input = event.target.closest(".q-card input");
      if (!input) return;
      var card = input.closest(".q-card");
      if (!card) return;
      var q = byId.get(card.dataset.qid);
      if (!q) return;
      var store = stateFor(card.dataset.ctx);
      var attrs = store[q.id] || {};
      attrs.selected = selectedFromCard(card);
      store[q.id] = attrs;
      if (card.dataset.ctx === "main") saveState();
      setSelectionUI(card, q);
    });

    document.addEventListener("click", function (event) {
      var actionNode = event.target.closest("[data-action]");
      if (actionNode) {
        var action = actionNode.dataset.action;
        var card = actionNode.closest(".q-card");
        if (action === "submit" && card) {
          submitCard(card);
          return;
        }
        if (action === "reveal" && card) {
          revealCard(card);
          return;
        }
        if (action === "retry" && card) {
          retryCard(card);
          return;
        }
        if (action === "wrong" && card) {
          toggleWrong(card.dataset.qid);
          return;
        }
        if (action === "wb-remove") {
          var wbItem = actionNode.closest("[data-wb-qid]");
          if (wbItem) {
            var id = wbItem.dataset.wbQid;
            var idx = state.wrong.indexOf(id);
            if (idx !== -1) {
              state.wrong.splice(idx, 1);
              saveState();
              syncWrongButtons();
              updateProgress();
              renderWrongbook();
              showToast("已移出错题本");
            }
          }
          return;
        }
        if (action === "wb-clear") {
          if (window.confirm("确定清空错题本吗？")) {
            state.wrong = [];
            saveState();
            syncWrongButtons();
            updateProgress();
            renderWrongbook();
            showToast("错题本已清空");
          }
          return;
        }
        if (action === "wb-go-bank") {
          resetToBank();
          return;
        }
        if (action === "open-redo") {
          openRedo();
          return;
        }
        if (action === "redo-restart") {
          if (!redoQuestions.length) return;
          if (!window.confirm("重新开始后，本次错题重做的作答会被清空，确定吗？")) return;
          redoAnswers = {};
          renderRedoList();
          updateRedoProgress();
          if (els.redoBody) els.redoBody.scrollTop = 0;
          return;
        }
        if (action === "reset-progress") {
          if (window.confirm("将清空全部作答记录、错题本和重做记录，确定吗？")) {
            try {
              localStorage.removeItem(LS_KEY);
            } catch (err) {
              /* ignore */
            }
            window.location.reload();
          }
          return;
        }
        if (action === "bank-prev") {
          if (bankState.page > 1) {
            bankState.page -= 1;
            renderBank();
            scrollBankTop();
          }
          return;
        }
        if (action === "bank-next") {
          bankState.page += 1;
          renderBank();
          scrollBankTop();
          return;
        }
      }

      var openWrong = event.target.closest("[data-open-wrongbook]");
      if (openWrong) {
        openWrongbook();
        return;
      }

      var bankTab = event.target.closest("[data-bank-type]");
      if (bankTab) {
        bankState.type = bankTab.dataset.bankType;
        bankState.page = 1;
        renderBank();
        return;
      }

      var closeBtn = event.target.closest("[data-close-dialog]");
      if (closeBtn) {
        var which = closeBtn.dataset.closeDialog;
        closeDialog(which === "redo" ? els.redoDialog : els.wrongDialog);
        return;
      }
    });

    if (els.bankChapter) {
      els.bankChapter.addEventListener("change", function () {
        bankState.chapter = els.bankChapter.value;
        bankState.page = 1;
        renderBank();
      });
    }
    if (els.bankStatus) {
      els.bankStatus.addEventListener("change", function () {
        bankState.status = els.bankStatus.value;
        bankState.page = 1;
        renderBank();
      });
    }
    if (els.bankSearch) {
      els.bankSearch.addEventListener("input", function () {
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(function () {
          bankState.query = els.bankSearch.value;
          bankState.page = 1;
          renderBank();
        }, 160);
      });
    }
    [els.wrongDialog, els.redoDialog].forEach(function (dialog) {
      if (!dialog) return;
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeDialog(dialog);
      });
    });
  }

  function scrollBankTop() {
    var bank = document.getElementById("bank");
    if (!bank) return;
    var top = bank.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > top + 200) {
      window.scrollTo({ top: Math.max(0, top - 68), behavior: "auto" });
    }
  }

  function cacheElements() {
    els = {
      topbarTitle: document.getElementById("topbarTitle"),
      topProgress: document.getElementById("topProgress"),
      sideProgressText: document.getElementById("sideProgressText"),
      sideProgressFill: document.getElementById("sideProgressFill"),
      chapterProgress: document.getElementById("chapterProgress"),
      statDone: document.getElementById("statDone"),
      statAccuracy: document.getElementById("statAccuracy"),
      statWrong: document.getElementById("statWrong"),
      homeProgressText: document.getElementById("homeProgressText"),
      homeProgressFill: document.getElementById("homeProgressFill"),
      bankList: document.getElementById("bankList"),
      bankSummary: document.getElementById("bankSummary"),
      bankPagination: document.getElementById("bankPagination"),
      bankChapter: document.getElementById("bankChapter"),
      bankStatus: document.getElementById("bankStatus"),
      bankSearch: document.getElementById("bankSearch"),
      wrongDialog: document.getElementById("wrongbook-dialog"),
      wbList: document.getElementById("wbList"),
      wbSummary: document.getElementById("wbSummary"),
      redoDialog: document.getElementById("redo-dialog"),
      redoList: document.getElementById("redoList"),
      redoProgress: document.getElementById("redoProgress"),
      redoBody: document.querySelector(".redo-body"),
      mobileScrim: document.getElementById("mobileScrim"),
      menuBtn: document.getElementById("menuBtn"),
      sidebarClose: document.getElementById("sidebarClose"),
      toast: document.getElementById("toast"),
      toTop: document.getElementById("toTop")
    };
  }

  function renderChapterProgress() {
    if (!els.chapterProgress) return;
    els.chapterProgress.innerHTML = Object.keys(CHAPTERS)
      .map(function (chapter) {
        return (
          '<div class="chapter-progress-item" data-chapter-progress="' +
          chapter +
          '">' +
          "<span>" +
          escapeHtml(CHAPTER_SHORT[chapter] || CHAPTERS[chapter]) +
          "</span>" +
          '<span class="bar"><span></span></span>' +
          '<span class="num">0/0</span>' +
          "</div>"
        );
      })
      .join("");
  }

  function init() {
    cacheElements();
    renderInlineQuizzes();
    renderChapterProgress();
    renderBankTypeCounts();
    initBankFilters();
    renderBank();
    syncBankFilterInputs();
    initNavigation();
    initEvents();
    updateProgress();
    if (els.toTop) {
      els.toTop.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "auto" });
      });
    }
    // The inline quizzes are injected after load and change the document height.
    // Re-anchor an initial deep link once all dynamic content exists.
    if (window.location.hash) {
      window.setTimeout(function () {
        var id = decodeURIComponent(window.location.hash.slice(1));
        var target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ block: "start", behavior: "instant" });
          window.dispatchEvent(new Event("scroll"));
        }
      }, 60);
    }
  }

  function reanchorHash() {
    if (!window.location.hash) return;
    var target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
  }

  window.addEventListener("load", function () {
    if (window.location.hash) {
      window.setTimeout(reanchorHash, 80);
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
