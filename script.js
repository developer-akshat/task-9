
(function () {
  "use strict";

  function loadJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }
  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* storage full or unavailable — fail silently, app still works in-memory */
    }
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }


  var dashboardView = document.getElementById("dashboardView");
  var featureViews = Array.prototype.slice.call(document.querySelectorAll(".feature-view"));
  var cardGrid = document.getElementById("cardGrid");
  var activeFeature = null; // guards double-open / overlapping views

  function openFeature(name) {
    if (activeFeature === name) return; // ignore double-click on the same card
    var view = document.getElementById("view-" + name);
    if (!view) return;

    dashboardView.hidden = true;
    featureViews.forEach(function (v) { v.hidden = v !== view; });
    activeFeature = name;
    view.scrollTop = 0;

    // Let each feature refresh itself the moment it opens
    if (name === "quote" && !quoteState.hasLoadedOnce) fetchQuote();
  }

  function closeFeature() {
    featureViews.forEach(function (v) { v.hidden = true; });
    dashboardView.hidden = false;
    activeFeature = null;
  }

  cardGrid.addEventListener("click", function (e) {
    var card = e.target.closest(".feature-card");
    if (!card) return;
    openFeature(card.dataset.feature);
  });

  document.querySelectorAll("[data-back]").forEach(function (btn) {
    btn.addEventListener("click", closeFeature);
  });
  var TODO_KEY = "pd_todos";
  var todoForm = document.getElementById("todoForm");
  var todoInput = document.getElementById("todoInput");
  var todoListEl = document.getElementById("todoList");
  var todoEmpty = document.getElementById("todoEmpty");
  var todoSummary = document.getElementById("todoSummary");
  var todos = loadJSON(TODO_KEY, []);

  function renderTodos() {
    todoListEl.innerHTML = "";
    todos.forEach(function (task) {
      var li = document.createElement("li");
      li.className = "todo-item" +
        (task.completed ? " is-completed" : "") +
        (task.important ? " is-important" : "");
      li.dataset.id = task.id;
      li.innerHTML =
        '<button class="icon-check' + (task.completed ? " is-active" : "") + '" data-action="complete" aria-label="Mark complete">' +
          (task.completed ? "✔" : "○") +
        "</button>" +
        '<span class="todo-item__text">' + escapeHTML(task.text) + "</span>" +
        '<button class="icon-star' + (task.important ? " is-active" : "") + '" data-action="important" aria-label="Mark important">★</button>' +
        '<button data-action="delete" aria-label="Delete task">✕</button>';
      todoListEl.appendChild(li);
    });
    todoEmpty.style.display = todos.length ? "none" : "block";

    var doneCount = todos.filter(function (t) { return t.completed; }).length;
    todoSummary.textContent = todos.length
      ? doneCount + " of " + todos.length + " done"
      : "No tasks yet";

    saveJSON(TODO_KEY, todos);
  }

  todoForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = todoInput.value.trim();
    if (!text) return;
    todos.push({ id: uid(), text: text, completed: false, important: false });
    todoInput.value = "";
    renderTodos();
  });

  // Event delegation: one listener handles complete / important / delete for every row
  todoListEl.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) return;
    var li = btn.closest(".todo-item");
    var task = todos.find(function (t) { return t.id === li.dataset.id; });
    if (!task) return;

    if (btn.dataset.action === "complete") task.completed = !task.completed;
    if (btn.dataset.action === "important") task.important = !task.important;
    if (btn.dataset.action === "delete") todos = todos.filter(function (t) { return t.id !== task.id; });

    renderTodos();
  });

  /* =========================================================
     3) DAILY PLANNER
     24 hourly slots, one entry per hour, current hour highlighted.
  ========================================================= */
  var PLANNER_KEY = "pd_planner";
  var plannerListEl = document.getElementById("plannerList");
  var plannerClearBtn = document.getElementById("plannerClear");
  var plannerData = loadJSON(PLANNER_KEY, {}); // { "6": "text", "14": "text", ... }
  var plannerSaveTimer = null;

  function formatHour(h) {
    var period = h < 12 ? "AM" : "PM";
    var display = h % 12 === 0 ? 12 : h % 12;
    return display + ":00 " + period;
  }

  function renderPlanner() {
    plannerListEl.innerHTML = "";
    var currentHour = new Date().getHours();
    for (var h = 0; h < 24; h++) {
      var row = document.createElement("div");
      row.className = "planner-slot" + (h === currentHour ? " is-now" : "");
      row.innerHTML =
        '<span class="planner-slot__time">' + formatHour(h) + "</span>" +
        '<input type="text" data-hour="' + h + '" placeholder="' + (h === currentHour ? "What\u2019s happening now?" : "Add a plan…") + '" value="' + escapeHTML(plannerData[h] || "") + '">' +
        '<button class="planner-slot__clear' + (plannerData[h] ? " is-visible" : "") + '" data-hour="' + h + '" aria-label="Clear slot">✕</button>';
      plannerListEl.appendChild(row);
    }
  }

  function schedulePlannerSave() {
    // Debounced — save a beat after the user stops typing, not on every keystroke
    clearTimeout(plannerSaveTimer);
    plannerSaveTimer = setTimeout(function () { saveJSON(PLANNER_KEY, plannerData); }, 400);
  }

  plannerListEl.addEventListener("input", function (e) {
    var input = e.target.closest("input[data-hour]");
    if (!input) return;
    var hour = input.dataset.hour;
    var value = input.value;
    if (value) plannerData[hour] = value; else delete plannerData[hour];
    var clearBtn = input.closest(".planner-slot").querySelector(".planner-slot__clear");
    clearBtn.classList.toggle("is-visible", !!value);
    schedulePlannerSave();
  });

  plannerListEl.addEventListener("click", function (e) {
    var clearBtn = e.target.closest(".planner-slot__clear");
    if (!clearBtn) return;
    var hour = clearBtn.dataset.hour;
    delete plannerData[hour];
    saveJSON(PLANNER_KEY, plannerData);
    renderPlanner();
  });

  plannerClearBtn.addEventListener("click", function () {
    plannerData = {};
    saveJSON(PLANNER_KEY, plannerData);
    renderPlanner();
  });

  /* =========================================================
     4) POMODORO TIMER
  ========================================================= */
  var timerDisplay = document.getElementById("timerDisplay");
  var sessionLabel = document.getElementById("sessionLabel");
  var startBtn = document.getElementById("startBtn");
  var pauseBtn = document.getElementById("pauseBtn");
  var resetBtn = document.getElementById("resetBtn");
  var workMinutesInput = document.getElementById("workMinutes");
  var breakMinutesInput = document.getElementById("breakMinutes");
  var pomodoroSummary = document.getElementById("pomodoroSummary");

  var pomodoro = {
    intervalId: null,      // guards against multiple intervals stacking up
    remaining: 25 * 60,
    session: "work"        // "work" | "break"
  };

  function formatMMSS(totalSeconds) {
    var m = Math.floor(totalSeconds / 60);
    var s = totalSeconds % 60;
    return (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
  }

  function renderPomodoro() {
    timerDisplay.textContent = formatMMSS(pomodoro.remaining);
    sessionLabel.textContent = pomodoro.session === "work" ? "Work Session" : "Break";
    sessionLabel.classList.toggle("is-break", pomodoro.session === "break");
    pomodoroSummary.textContent = formatMMSS(pomodoro.remaining) + " · " + (pomodoro.intervalId ? "running" : "ready");
  }

  function playChime() {
    // Short beep via Web Audio API — no external sound file needed
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.frequency.value = 880;
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
      osc.start();
      osc.stop(ctx.currentTime + 0.9);
    } catch (err) { /* audio not available — silently skip */ }
  }

  function tick() {
    pomodoro.remaining--;
    if (pomodoro.remaining <= 0) {
      playChime();
      pomodoro.session = pomodoro.session === "work" ? "break" : "work";
      var minutes = pomodoro.session === "work"
        ? parseInt(workMinutesInput.value, 10) || 25
        : parseInt(breakMinutesInput.value, 10) || 5;
      pomodoro.remaining = minutes * 60;
      // Auto-continues into the next session so focus/break flow without a click
    }
    renderPomodoro();
  }

  startBtn.addEventListener("click", function () {
    if (pomodoro.intervalId) return; // prevent stacking multiple intervals
    pomodoro.intervalId = setInterval(tick, 1000);
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    renderPomodoro();
  });

  pauseBtn.addEventListener("click", function () {
    clearInterval(pomodoro.intervalId);
    pomodoro.intervalId = null;
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    renderPomodoro();
  });

  resetBtn.addEventListener("click", function () {
    clearInterval(pomodoro.intervalId);
    pomodoro.intervalId = null;
    pomodoro.session = "work";
    pomodoro.remaining = (parseInt(workMinutesInput.value, 10) || 25) * 60;
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    renderPomodoro();
  });

  [workMinutesInput, breakMinutesInput].forEach(function (input) {
    input.addEventListener("change", function () {
      if (pomodoro.intervalId) return; // don't rewrite time mid-run
      if (pomodoro.session === "work") pomodoro.remaining = (parseInt(workMinutesInput.value, 10) || 25) * 60;
      else pomodoro.remaining = (parseInt(breakMinutesInput.value, 10) || 5) * 60;
      renderPomodoro();
    });
  });

  /* =========================================================
     5) MOTIVATION QUOTE
     Fetches a random quote; falls back to a local line if the
     API is unreachable so the card is never left broken.
  ========================================================= */
  var quoteText = document.getElementById("quoteText");
  var quoteAuthor = document.getElementById("quoteAuthor");
  var quoteCard = document.getElementById("quoteCard");
  var newQuoteBtn = document.getElementById("newQuoteBtn");
  var quoteState = { hasLoadedOnce: false };

  var FALLBACK_QUOTES = [
    { quote: "The secret of getting ahead is getting started.", author: "Mark Twain" },
    { quote: "Small daily improvements are the key to staggering long-term results.", author: "James Clear" },
    { quote: "Well begun is half done.", author: "Aristotle" },
    { quote: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
    { quote: "You don't have to see the whole staircase, just take the first step.", author: "Martin Luther King Jr." }
  ];

  function renderQuote(text, author) {
    quoteText.textContent = "\u201C" + text + "\u201D";
    quoteAuthor.textContent = author ? "— " + author : "";
  }

  function fetchQuote() {
    quoteCard.classList.add("is-loading");
    newQuoteBtn.disabled = true;
    quoteText.textContent = "Finding a good line…";
    quoteAuthor.textContent = "";

    fetch("https://dummyjson.com/quotes/random")
      .then(function (res) {
        if (!res.ok) throw new Error("Quote API responded with an error");
        return res.json();
      })
      .then(function (data) {
        renderQuote(data.quote, data.author);
      })
      .catch(function () {
        // Network/API failure — fall back so the card never stays blank
        var pick = FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)];
        renderQuote(pick.quote, pick.author);
      })
      .finally(function () {
        quoteCard.classList.remove("is-loading");
        newQuoteBtn.disabled = false;
        quoteState.hasLoadedOnce = true;
      });
  }

  newQuoteBtn.addEventListener("click", fetchQuote);

  var weatherIcon = document.getElementById("weatherIcon");
  var weatherTemp = document.getElementById("weatherTemp");
  var weatherCondition = document.getElementById("weatherCondition");
  var weatherLocation = document.getElementById("weatherLocation");
  var weatherHumidity = document.getElementById("weatherHumidity");
  var weatherWind = document.getElementById("weatherWind");

  var DEFAULT_LOCATION = { lat: 28.6139, lon: 77.2090, name: "New Delhi (default)" };

  var WEATHER_CODE_MAP = {
    0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
    45: ["Fog", "🌫️"], 48: ["Depositing rime fog", "🌫️"],
    51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Dense drizzle", "🌦️"],
    61: ["Light rain", "🌧️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
    71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "🌨️"],
    80: ["Rain showers", "🌦️"], 81: ["Rain showers", "🌧️"], 82: ["Violent showers", "⛈️"],
    95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm with hail", "⛈️"], 99: ["Thunderstorm with hail", "⛈️"]
  };

  function renderWeatherError() {
    weatherCondition.textContent = "Weather unavailable right now";
    weatherTemp.textContent = "--°";
    weatherIcon.textContent = "🌡️";
    weatherHumidity.textContent = "Humidity --%";
    weatherWind.textContent = "Wind -- km/h";
  }

  function fetchWeather(lat, lon, locationName) {
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
      "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code";

    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error("Weather API responded with an error");
        return res.json();
      })
      .then(function (data) {
        var c = data.current;
        var mapped = WEATHER_CODE_MAP[c.weather_code] || ["Unknown", "🌡️"];
        weatherTemp.textContent = Math.round(c.temperature_2m) + "°C";
        weatherCondition.textContent = mapped[0];
        weatherIcon.textContent = mapped[1];
        weatherHumidity.textContent = "Humidity " + Math.round(c.relative_humidity_2m) + "%";
        weatherWind.textContent = "Wind " + Math.round(c.wind_speed_10m) + " km/h";
        weatherLocation.textContent = locationName;
      })
      .catch(function () {
        renderWeatherError();
        weatherLocation.textContent = locationName;
      });
  }

  function initWeather() {
    if (!navigator.geolocation) {
      weatherLocation.textContent = DEFAULT_LOCATION.name;
      fetchWeather(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon, DEFAULT_LOCATION.name);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        var name = "Current location";
        weatherLocation.textContent = name;
        fetchWeather(pos.coords.latitude, pos.coords.longitude, name);
      },
      function () {
        // User denied location — fall back gracefully rather than leaving the widget blank
        weatherLocation.textContent = DEFAULT_LOCATION.name;
        fetchWeather(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lon, DEFAULT_LOCATION.name);
      },
      { timeout: 8000 }
    );
  }

  var timeDisplay = document.getElementById("timeDisplay");
  var dateDisplay = document.getElementById("dateDisplay");
  var dateTimeIntervalId = null;

  function updateDateTime() {
    var now = new Date();
    var hours = now.getHours();
    var period = hours >= 12 ? "PM" : "AM";
    var displayHours = hours % 12 === 0 ? 12 : hours % 12;
    var minutes = now.getMinutes();
    var seconds = now.getSeconds();
    timeDisplay.textContent =
      displayHours + ":" + (minutes < 10 ? "0" + minutes : minutes) + ":" + (seconds < 10 ? "0" + seconds : seconds) + " " + period;

    dateDisplay.textContent = now.toLocaleDateString(undefined, {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
  }

  function startClock() {
    if (dateTimeIntervalId) return; // avoid overlapping intervals if this ever runs twice
    updateDateTime(); // show immediately instead of waiting a full second
    dateTimeIntervalId = setInterval(updateDateTime, 1000);
  }


  var bgLayer = document.getElementById("bgLayer");
  var brandMark = document.getElementById("brandMark");

  function timeOfDayFor(hour) {
    if (hour >= 5 && hour < 11) return "morning";
    if (hour >= 11 && hour < 17) return "afternoon";
    if (hour >= 17 && hour < 20) return "evening";
    return "night"; // covers 20:00–04:59
  }

  var BRAND_ICON = { morning: "🌅", afternoon: "☀️", evening: "🌇", night: "🌙" };

  function updateBackground() {
    var period = timeOfDayFor(new Date().getHours());
    bgLayer.setAttribute("data-time", period);
    brandMark.textContent = BRAND_ICON[period];
  }

  var THEME_KEY = "pd_theme";
  var themeToggle = document.getElementById("themeToggle");
  var themeThumb = document.getElementById("themeThumb");

  function applyThemeUI(theme) {
    themeThumb.textContent = theme === "dark" ? "🌙" : "☀️";
    themeToggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
  }

  themeToggle.addEventListener("click", function () {
    var current = document.documentElement.getAttribute("data-theme");
    var next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    saveJSON(THEME_KEY, next);
    applyThemeUI(next);
  });

  /* =========================================================
     10) DAILY GOALS
  ========================================================= */
  var GOALS_KEY = "pd_goals";
  var goalForm = document.getElementById("goalForm");
  var goalInput = document.getElementById("goalInput");
  var goalsListEl = document.getElementById("goalsList");
  var goalsEmpty = document.getElementById("goalsEmpty");
  var goalProgressText = document.getElementById("goalProgressText");
  var goalProgressFill = document.getElementById("goalProgressFill");
  var goalsSummary = document.getElementById("goalsSummary");
  var goals = loadJSON(GOALS_KEY, []);

  function renderGoals() {
    goalsListEl.innerHTML = "";
    goals.forEach(function (goal) {
      var li = document.createElement("li");
      li.className = "goal-item" + (goal.completed ? " is-completed" : "");
      li.dataset.id = goal.id;
      li.innerHTML =
        '<button class="goal-item__check" data-action="toggle" aria-label="Mark goal complete">' + (goal.completed ? "✔" : "") + "</button>" +
        '<span class="goal-item__text">' + escapeHTML(goal.text) + "</span>" +
        '<button class="goal-item__delete" data-action="delete" aria-label="Delete goal">✕</button>';
      goalsListEl.appendChild(li);
    });
    goalsEmpty.style.display = goals.length ? "none" : "block";

    var completedCount = goals.filter(function (g) { return g.completed; }).length;
    var total = goals.length;
    var progressLabel = total ? completedCount + " of " + total + " completed" : "No goals set for today";
    goalProgressText.textContent = progressLabel;
    goalsSummary.textContent = progressLabel;
    goalProgressFill.style.width = total ? Math.round((completedCount / total) * 100) + "%" : "0%";

    saveJSON(GOALS_KEY, goals);
  }

  goalForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = goalInput.value.trim();
    if (!text) return;
    goals.push({ id: uid(), text: text, completed: false });
    goalInput.value = "";
    renderGoals();
  });

  goalsListEl.addEventListener("click", function (e) {
    var btn = e.target.closest("button[data-action]");
    if (!btn) return;
    var li = btn.closest(".goal-item");
    var goal = goals.find(function (g) { return g.id === li.dataset.id; });
    if (!goal) return;

    if (btn.dataset.action === "toggle") goal.completed = !goal.completed;
    if (btn.dataset.action === "delete") goals = goals.filter(function (g) { return g.id !== goal.id; });

    renderGoals();
  });

  /* ---------------------------------------------------------
     Shared helper — escape user text before injecting as HTML
  --------------------------------------------------------- */
  function escapeHTML(str) {
    var div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }


  function init() {
    applyThemeUI(document.documentElement.getAttribute("data-theme"));

    renderTodos();
    renderPlanner();
    renderGoals();
    renderPomodoro();

    startClock();
    updateBackground();
    setInterval(updateBackground, 60 * 1000); // re-check every minute in case the app stays open across a boundary

    initWeather();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
