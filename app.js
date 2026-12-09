// ไฟล์: app.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, collection, getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  firebaseConfig, APPS_SCRIPT_URL, TEACHER_REGISTER_CODE, QUIZ_SETTINGS, UNITS
} from "./config.js";

// เริ่มต้น Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// State หลักของแอป
let currentUser = null;
let allStudentsCache = [];
let usageInterval = null;

// State ขณะทำข้อสอบ
let activeQuiz = {
  unit: null,
  questions: [],
  currentIndex: 0,
  selectedAnswers: {},
  startTime: null,
  timerInterval: null
};

// ==================== Helpers ====================
const $ = (id) => document.getElementById(id);

function showLoading(text = "กำลังโหลด...") {
  $("loadingText").textContent = text;
  $("loadingOverlay").classList.remove("hidden");
}
function hideLoading() { $("loadingOverlay").classList.add("hidden"); }

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  setTimeout(() => t.classList.add("hidden"), 3200);
}

async function hashPassword(str) {
  if (window.crypto && window.crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return btoa(unescape(encodeURIComponent(str)));
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatDuration(sec = 0) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h} ชม. ${m} น.`;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function formatDate(iso) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("th-TH", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit"
  });
}

// ==================== Theme Toggle ====================
function initTheme() {
  const saved = localStorage.getItem("aircon_theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  $("themeToggle").textContent = saved === "dark" ? "☀️" : "🌙";
}
$("themeToggle").addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("aircon_theme", next);
  $("themeToggle").textContent = next === "dark" ? "☀️" : "🌙";
});

// ==================== Navigation ====================
function switchView(viewId) {
  document.querySelectorAll(".view-section").forEach(el => el.classList.add("hidden"));
  $(viewId).classList.remove("hidden");

  document.querySelectorAll("#navTabs .seg-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.view === viewId);
  });
}

document.querySelectorAll("#navTabs .seg-btn").forEach(btn => {
  btn.addEventListener("click", async () => {
    const target = btn.dataset.view;
    if (target === "leaderboardView") await renderLeaderboard();
    if (target === "teacherDashboard") await renderTeacherDashboard();
    if (target === "studentDashboard") await renderStudentDashboard();
    switchView(target);
  });
});

$("viewAllRankBtn").addEventListener("click", async () => {
  await renderLeaderboard();
  switchView("leaderboardView");
});

// ==================== Auth (Login / Register / Profile) ====================
document.querySelectorAll("#authModeSwitch .seg-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#authModeSwitch .seg-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    const isLogin = btn.dataset.auth === "login";
    $("loginForm").classList.toggle("hidden", !isLogin);
    $("registerForm").classList.toggle("hidden", isLogin);
  });
});

$("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = $("regUsername").value.trim().toLowerCase().replace(/\s+/g, "");
  const password = $("regPassword").value;
  const teacherCode = $("regTeacherCode").value.trim();

  if (username.length < 3) return showToast("Username ต้องมีอย่างน้อย 3 ตัวอักษร");

  showLoading("กำลังสร้างบัญชี...");
  try {
    const userRef = doc(db, "users", username);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      hideLoading();
      return showToast("Username นี้ถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น");
    }

    const role = (teacherCode && teacherCode === TEACHER_REGISTER_CODE) ? "teacher" : "student";
    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();

    const newUser = {
      username,
      passwordHash,
      role,
      firstName: "",
      lastName: "",
      profileCompleted: false,
      loginCount: 1,
      totalTimeSpentSec: 0,
      lastActive: now,
      createdAt: now,
      totalBestScore: 0,
      totalBestTimeSec: 0,
      totalQuestionsAnswered: 0,
      unitProgress: {}
    };

    await setDoc(userRef, newUser);
    currentUser = newUser;
    localStorage.setItem("aircon_session_user", username);
    hideLoading();
    showToast("สมัครสมาชิกสำเร็จ กรุณากรอกชื่อ-นามสกุล");
    switchView("profileSetupView");
  } catch (err) {
    hideLoading();
    showToast("เกิดข้อผิดพลาด: " + err.message);
  }
});

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = $("loginUsername").value.trim().toLowerCase();
  const password = $("loginPassword").value;

  showLoading("กำลังเข้าสู่ระบบ...");
  try {
    const userRef = doc(db, "users", username);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      hideLoading();
      return showToast("ไม่พบชื่อผู้ใช้นี้ในระบบ");
    }

    const data = snap.data();
    const hashed = await hashPassword(password);
    if (data.passwordHash !== hashed) {
      hideLoading();
      return showToast("รหัสผ่านไม่ถูกต้อง");
    }

    const now = new Date().toISOString();
    data.loginCount = (data.loginCount || 0) + 1;
    data.lastActive = now;

    await updateDoc(userRef, {
      loginCount: data.loginCount,
      lastActive: now
    });

    currentUser = data;
    localStorage.setItem("aircon_session_user", username);
    hideLoading();
    enterAppAfterAuth();
  } catch (err) {
    hideLoading();
    showToast("เกิดข้อผิดพลาด: " + err.message);
  }
});

$("profileSetupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const firstName = $("setupFirstName").value.trim();
  const lastName = $("setupLastName").value.trim();
  if (!firstName || !lastName) return;

  showLoading("กำลังบันทึกข้อมูล...");
  try {
    await updateDoc(doc(db, "users", currentUser.username), {
      firstName,
      lastName,
      profileCompleted: true
    });
    currentUser.firstName = firstName;
    currentUser.lastName = lastName;
    currentUser.profileCompleted = true;
    hideLoading();
    enterAppAfterAuth();
  } catch (err) {
    hideLoading();
    showToast("บันทึกไม่สำเร็จ: " + err.message);
  }
});

$("logoutBtn").addEventListener("click", () => {
  clearInterval(usageInterval);
  localStorage.removeItem("aircon_session_user");
  currentUser = null;
  $("navTabs").classList.add("hidden");
  $("logoutBtn").classList.add("hidden");
  switchView("authView");
});

function startUsageTracker() {
  clearInterval(usageInterval);
  usageInterval = setInterval(async () => {
    if (!currentUser) return;
    currentUser.totalTimeSpentSec = (currentUser.totalTimeSpentSec || 0) + 30;
    const now = new Date().toISOString();
    currentUser.lastActive = now;
    try {
      await updateDoc(doc(db, "users", currentUser.username), {
        totalTimeSpentSec: currentUser.totalTimeSpentSec,
        lastActive: now
      });
    } catch (_) {}
  }, 30000); // อัปเดตเวลาใช้งานทุก 30 วินาที
}

async function enterAppAfterAuth() {
  if (!currentUser.profileCompleted) {
    switchView("profileSetupView");
    return;
  }

  $("navTabs").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
  $("tabTeacher").classList.toggle("hidden", currentUser.role !== "teacher");
  startUsageTracker();

  if (currentUser.role === "teacher") {
    await renderTeacherDashboard();
    switchView("teacherDashboard");
  } else {
    await renderStudentDashboard();
    switchView("studentDashboard");
  }
}

// ==================== Student Dashboard & Rank ====================
async function fetchAllStudents() {
  const snap = await getDocs(collection(db, "users"));
  const list = [];
  snap.forEach(d => {
    const u = d.data();
    if (u.role === "student") list.push(u);
  });

  // เรียงตามคะแนนสูงสุด -> ถ้าคะแนนเท่ากัน เวลาน้อยกว่าขึ้นก่อน
  list.sort((a, b) => {
    const scoreDiff = (b.totalBestScore || 0) - (a.totalBestScore || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const timeA = (a.totalBestScore || 0) > 0 ? (a.totalBestTimeSec || 999999) : 999999;
    const timeB = (b.totalBestScore || 0) > 0 ? (b.totalBestTimeSec || 999999) : 999999;
    return timeA - timeB;
  });

  allStudentsCache = list;
  return list;
}

async function renderStudentDashboard() {
  showLoading("กำลังโหลดข้อมูลบทเรียน...");
  try {
    // ดึงข้อมูลล่าสุดของตัวเอง
    const meSnap = await getDoc(doc(db, "users", currentUser.username));
    if (meSnap.exists()) currentUser = meSnap.data();

    const students = await fetchAllStudents();
    const myRankIndex = students.findIndex(s => s.username === currentUser.username);

    $("studentGreeting").textContent = `สวัสดี, ${currentUser.firstName} ${currentUser.lastName} (@${currentUser.username})`;
    $("studentTotalScore").textContent = `${currentUser.totalBestScore || 0} / ${UNITS.length * QUIZ_SETTINGS.questionsPerAttempt}`;
    $("studentMyRank").textContent = myRankIndex >= 0 ? `#${myRankIndex + 1}` : "-";

    // Top 3 Preview
    const medals = ["🥇", "🥈", "🥉"];
    const top3 = students.slice(0, 3);
    $("topRankPreview").innerHTML = top3.length
      ? top3.map((s, idx) => `
          <div class="rank-chip">
            <div class="rank-chip-left">
              <span class="medal">${medals[idx]}</span>
              <div>
                <strong>${s.username}</strong>
                <div class="muted" style="font-size:0.78rem;">เวลา ${formatDuration(s.totalBestTimeSec || 0)}</div>
              </div>
            </div>
            <strong>${s.totalBestScore || 0} คะแนน</strong>
          </div>
        `).join("")
      : `<p class="muted">ยังไม่มีข้อมูลอันดับคะแนน</p>`;

    // การ์ด 8 บทเรียน
    const progress = currentUser.unitProgress || {};
    $("unitsGrid").innerHTML = UNITS.map(unit => {
      const up = progress[unit.id] || { attempts: [], bestScore: 0 };
      const usedAttempts = (up.attempts || []).length;
      const isMaxed = usedAttempts >= QUIZ_SETTINGS.maxAttempts;

      return `
        <div class="unit-card">
          <div>
            <div class="unit-top">
              <span class="badge">${unit.code}</span>
              <span class="badge secondary">ทำแล้ว ${usedAttempts}/${QUIZ_SETTINGS.maxAttempts} ครั้ง</span>
            </div>
            <div class="unit-title">${unit.title}</div>
            <div class="unit-desc">${unit.desc}</div>
          </div>
          <div>
            <div class="unit-stats">
              <span class="muted">คะแนนสูงสุด</span>
              <strong>${up.bestScore || 0} / ${QUIZ_SETTINGS.questionsPerAttempt}</strong>
            </div>
            <button
              class="btn-primary full-width"
              style="margin-top:12px;"
              data-start-unit="${unit.id}"
              ${isMaxed ? "disabled" : ""}
            >
              ${isMaxed ? "ทำครบ 3 ครั้งแล้ว" : (usedAttempts === 0 ? "เริ่มทำแบบทดสอบ" : `ทำซ้ำครั้งที่ ${usedAttempts + 1}`)}
            </button>
          </div>
        </div>
      `;
    }).join("");

    document.querySelectorAll("[data-start-unit]").forEach(btn => {
      btn.addEventListener("click", () => startQuiz(btn.dataset.startUnit));
    });
  } catch (err) {
    showToast("โหลดข้อมูลไม่สำเร็จ: " + err.message);
  } finally {
    hideLoading();
  }
}

async function renderLeaderboard() {
  showLoading("กำลังโหลดตารางอันดับ...");
  try {
    const students = await fetchAllStudents();
    $("fullLeaderboardBody").innerHTML = students.map((s, idx) => `
      <tr>
        <td><strong>#${idx + 1}</strong></td>
        <td><strong>${s.username}</strong> ${s.username === currentUser.username ? '<span class="badge">คุณ</span>' : ''}</td>
        <td><strong>${s.totalBestScore || 0}</strong> / 160</td>
        <td>${formatDuration(s.totalBestTimeSec || 0)}</td>
        <td>${s.totalQuestionsAnswered || 0} ข้อ</td>
      </tr>
    `).join("") || `<tr><td colspan="5" class="muted">ยังไม่มีข้อมูลนักเรียน</td></tr>`;
  } finally {
    hideLoading();
  }
}

// ==================== Quiz Engine (สุ่มข้อ + ไม่ซ้ำรอบเดิม + สุ่มตัวเลือก) ====================
async function startQuiz(unitId) {
  const unit = UNITS.find(u => u.id === unitId);
  const up = (currentUser.unitProgress && currentUser.unitProgress[unitId]) || { attempts: [], usedQuestionIds: [] };

  if ((up.attempts || []).length >= QUIZ_SETTINGS.maxAttempts) {
    return showToast("คุณทำแบบทดสอบบทนี้ครบ 3 ครั้งแล้ว");
  }

  showLoading(`กำลังดึงข้อสอบ ${unit.code} จากคลังข้อสอบ...`);
  try {
    const res = await fetch(`${APPS_SCRIPT_URL}?unit=${encodeURIComponent(unitId)}`);
    const json = await res.json();

    if (json.status !== "ok" || !json.questions || json.questions.length === 0) {
      hideLoading();
      return showToast("ยังไม่มีข้อสอบในบทเรียนนี้ กรุณาแจ้งครูผู้สอน");
    }

    // คัดข้อสอบที่ยังไม่เคยทำในรอบก่อนๆ ก่อน เพื่อให้แต่ละรอบข้อสอบไม่ซ้ำกัน
    const usedIds = new Set(up.usedQuestionIds || []);
    const unseen = shuffleArray(json.questions.filter(q => !usedIds.has(q.id)));
    const seen = shuffleArray(json.questions.filter(q => usedIds.has(q.id)));

    const needed = Math.min(QUIZ_SETTINGS.questionsPerAttempt, json.questions.length);
    const picked = [...unseen, ...seen].slice(0, needed).map(q => ({
      id: q.id,
      question: q.question,
      correctAnswer: q.correctAnswer, // ตัวเลือกแรกจาก Google Sheet ถูกเสมอ
      shuffledChoices: shuffleArray(q.choices) // สุ่มลำดับตัวเลือกตอนแสดงจริง
    }));

    activeQuiz = {
      unit,
      questions: picked,
      currentIndex: 0,
      selectedAnswers: {},
      startTime: Date.now(),
      timerInterval: null
    };

    $("quizUnitBadge").textContent = `${unit.code}: ${unit.title}`;
    $("quizAttemptBadge").textContent = `ครั้งที่ ${(up.attempts || []).length + 1} / ${QUIZ_SETTINGS.maxAttempts}`;

    clearInterval(activeQuiz.timerInterval);
    activeQuiz.timerInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - activeQuiz.startTime) / 1000);
      $("quizTimer").textContent = `⏱ ${formatDuration(sec)}`;
    }, 1000);

    hideLoading();
    switchView("quizView");
    renderCurrentQuestion();
  } catch (err) {
    hideLoading();
    showToast("ไม่สามารถเชื่อมต่อคลังข้อสอบได้: " + err.message);
  }
}

function renderCurrentQuestion() {
  const { questions, currentIndex, selectedAnswers } = activeQuiz;
  const q = questions[currentIndex];
  const total = questions.length;

  $("quizCounter").textContent = `ข้อ ${currentIndex + 1} / ${total}`;
  $("quizProgressFill").style.width = `${((currentIndex + 1) / total) * 100}%`;
  $("questionText").textContent = `${currentIndex + 1}. ${q.question}`;

  const letters = ["ก", "ข", "ค", "ง"];
  $("choicesList").innerHTML = q.shuffledChoices.map((choice, idx) => {
    const isSelected = selectedAnswers[q.id] === choice;
    return `
      <button class="choice-btn ${isSelected ? "selected" : ""}" data-choice-idx="${idx}">
        <span class="choice-letter">${letters[idx]}</span>
        <span>${choice}</span>
      </button>
    `;
  }).join("");

  document.querySelectorAll(".choice-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const chosen = q.shuffledChoices[Number(btn.dataset.choiceIdx)];
      activeQuiz.selectedAnswers[q.id] = chosen;
      renderCurrentQuestion();
    });
  });

  const nextBtn = $("nextQuestionBtn");
  nextBtn.disabled = !selectedAnswers[q.id];
  nextBtn.textContent = currentIndex === total - 1 ? "ส่งคำตอบและดูคะแนน ✓" : "ข้อถัดไป →";
}

$("nextQuestionBtn").addEventListener("click", () => {
  if (activeQuiz.currentIndex < activeQuiz.questions.length - 1) {
    activeQuiz.currentIndex++;
    renderCurrentQuestion();
  } else {
    finishQuiz();
  }
});

$("cancelQuizBtn").addEventListener("click", () => {
  if (confirm("ต้องการออกจากแบบทดสอบนี้ใช่หรือไม่? (คะแนนรอบนี้จะไม่ถูกบันทึก)")) {
    clearInterval(activeQuiz.timerInterval);
    switchView("studentDashboard");
  }
});

async function finishQuiz() {
  clearInterval(activeQuiz.timerInterval);
  const durationSec = Math.max(1, Math.floor((Date.now() - activeQuiz.startTime) / 1000));
  const { unit, questions, selectedAnswers } = activeQuiz;

  let score = 0;
  const newUsedIds = [];
  questions.forEach(q => {
    newUsedIds.push(q.id);
    if (selectedAnswers[q.id] === q.correctAnswer) score += 1;
  });

  showLoading("กำลังบันทึกคะแนน...");
  try {
    const userRef = doc(db, "users", currentUser.username);
    const snap = await getDoc(userRef);
    const userData = snap.data();

    const unitProgress = userData.unitProgress || {};
    const curUnit = unitProgress[unit.id] || { attempts: [], usedQuestionIds: [], bestScore: 0, bestTimeSec: 0 };

    curUnit.attempts.push({
      attemptNo: curUnit.attempts.length + 1,
      score,
      total: questions.length,
      durationSec,
      submittedAt: new Date().toISOString()
    });

    // บันทึก ID ข้อสอบที่ทำไปแล้วเพื่อไม่ให้สุ่มซ้ำในรอบถัดไป
    curUnit.usedQuestionIds = Array.from(new Set([...(curUnit.usedQuestionIds || []), ...newUsedIds]));

    // คิดเฉพาะรอบที่ได้คะแนนสูงสุด (ถ้าคะแนนเท่ากัน เอาเวลาที่น้อยกว่า)
    const bestAttempt = [...curUnit.attempts].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.durationSec - b.durationSec;
    })[0];

    curUnit.bestScore = bestAttempt.score;
    curUnit.bestTimeSec = bestAttempt.durationSec;
    unitProgress[unit.id] = curUnit;

    // คำนวณคะแนนรวมสูงสุดและเวลารวมของรอบที่ดีที่สุดทุกบท
    let totalBestScore = 0;
    let totalBestTimeSec = 0;
    Object.values(unitProgress).forEach(u => {
      totalBestScore += (u.bestScore || 0);
      totalBestTimeSec += (u.bestTimeSec || 0);
    });

    const totalQuestionsAnswered = (userData.totalQuestionsAnswered || 0) + questions.length;

    await updateDoc(userRef, {
      unitProgress,
      totalBestScore,
      totalBestTimeSec,
      totalQuestionsAnswered,
      lastActive: new Date().toISOString()
    });

    currentUser = { ...userData, unitProgress, totalBestScore, totalBestTimeSec, totalQuestionsAnswered };

    $("resultUnitTitle").textContent = `${unit.code}: ${unit.title}`;
    $("resultScoreText").textContent = `${score} / ${questions.length}`;
    $("resultMetaText").textContent = `ใช้เวลา ${formatDuration(durationSec)} • คะแนนสูงสุดของบทนี้: ${curUnit.bestScore}/${questions.length}`;

    hideLoading();
    switchView("quizResultView");
  } catch (err) {
    hideLoading();
    showToast("บันทึกคะแนนไม่สำเร็จ: " + err.message);
  }
}

$("backToHomeBtn").addEventListener("click", async () => {
  await renderStudentDashboard();
  switchView("studentDashboard");
});

// ==================== Teacher Dashboard (Admin) ====================
function analyzeStrengthWeakness(unitProgress = {}) {
  const attempted = UNITS.map(u => {
    const p = unitProgress[u.id];
    if (!p || !p.attempts || p.attempts.length === 0) return null;
    return { code: u.code, score: p.bestScore || 0 };
  }).filter(Boolean);

  if (attempted.length === 0) return { strong: [], weak: [] };

  const strong = attempted.filter(a => a.score >= 14).sort((a, b) => b.score - a.score);
  const weak = attempted.filter(a => a.score < 12).sort((a, b) => a.score - b.score);

  // ถ้ายังไม่มีตัวที่เข้าเกณฑ์ ให้หยิบบทสูงสุด/ต่ำสุดมาแสดง
  if (strong.length === 0) {
    const top = [...attempted].sort((a, b) => b.score - a.score)[0];
    if (top.score > 0) strong.push(top);
  }
  if (weak.length === 0 && attempted.length > 1) {
    const low = [...attempted].sort((a, b) => a.score - b.score)[0];
    if (low.score < 20) weak.push(low);
  }
  return { strong: strong.slice(0, 2), weak: weak.slice(0, 2) };
}

async function renderTeacherDashboard(filterText = "") {
  showLoading("กำลังโหลดข้อมูลนักเรียนทั้งหมด...");
  try {
    const students = await fetchAllStudents();
    const totalStudents = students.length;
    const avgScore = totalStudents
      ? (students.reduce((acc, s) => acc + (s.totalBestScore || 0), 0) / totalStudents).toFixed(1)
      : 0;
    const totalQ = students.reduce((acc, s) => acc + (s.totalQuestionsAnswered || 0), 0);

    $("kpiTotalStudents").textContent = totalStudents;
    $("kpiAvgScore").textContent = `${avgScore} / 160`;
    $("kpiTotalQuestions").textContent = `${totalQ} ข้อ`;

    const q = filterText.trim().toLowerCase();
    const filtered = students.filter(s =>
      !q ||
      (s.username || "").toLowerCase().includes(q) ||
      `${s.firstName || ""} ${s.lastName || ""}`.toLowerCase().includes(q)
    );

    $("teacherStudentBody").innerHTML = filtered.map(s => {
      const up = s.unitProgress || {};
      const unitCells = UNITS.map((u, idx) => {
        const score = up[u.id]?.bestScore;
        return `<div class="unit-mini" title="${u.title}">บ.${idx + 1}: <strong>${score !== undefined ? score : "-"}</strong></div>`;
      }).join("");

      const { strong, weak } = analyzeStrengthWeakness(up);
      const strongHtml = strong.length
        ? strong.map(x => `<span class="tag-strong">จุดแข็ง: ${x.code} (${x.score})</span>`).join("")
        : `<span class="muted">-</span>`;
      const weakHtml = weak.length
        ? weak.map(x => `<span class="tag-weak">จุดอ่อน: ${x.code} (${x.score})</span>`).join("")
        : "";

      return `
        <tr>
          <td>
            <strong>${s.firstName || "-"} ${s.lastName || ""}</strong>
            <div class="muted">@${s.username}</div>
          </td>
          <td>
            <div>เข้าใช้: <strong>${s.loginCount || 0}</strong> ครั้ง</div>
            <div>เวลา: <strong>${formatDuration(s.totalTimeSpentSec || 0)}</strong></div>
            <div class="muted" style="font-size:0.78rem;">ล่าสุด: ${formatDate(s.lastActive)}</div>
          </td>
          <td><strong>${s.totalQuestionsAnswered || 0}</strong> ข้อ</td>
          <td><div class="unit-mini-grid">${unitCells}</div></td>
          <td><strong style="color:var(--primary); font-size:1rem;">${s.totalBestScore || 0}</strong> / 160</td>
          <td><div>${strongHtml}</div><div>${weakHtml}</div></td>
          <td>
            <button class="btn-danger-sm" data-reset-user="${s.username}">รีเซ็ตรหัส (12345678)</button>
          </td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="7" class="muted">ไม่พบข้อมูลนักเรียน</td></tr>`;

    document.querySelectorAll("[data-reset-user]").forEach(btn => {
      btn.addEventListener("click", () => resetStudentPassword(btn.dataset.resetUser));
    });
  } catch (err) {
    showToast("โหลดข้อมูลครูไม่สำเร็จ: " + err.message);
  } finally {
    hideLoading();
  }
}

async function resetStudentPassword(username) {
  if (!confirm(`ยืนยันการรีเซ็ตรหัสผ่านของ @${username} เป็นค่าเริ่มต้น "12345678" ใช่หรือไม่?`)) return;
  showLoading("กำลังรีเซ็ตรหัสผ่าน...");
  try {
    const defaultHash = await hashPassword("12345678");
    await updateDoc(doc(db, "users", username), { passwordHash: defaultHash });
    hideLoading();
    showToast(`รีเซ็ตรหัสผ่านของ @${username} เป็น 12345678 เรียบร้อยแล้ว`);
  } catch (err) {
    hideLoading();
    showToast("รีเซ็ตไม่สำเร็จ: " + err.message);
  }
}

$("teacherSearchInput").addEventListener("input", (e) => renderTeacherDashboard(e.target.value));
$("refreshTeacherBtn").addEventListener("click", () => renderTeacherDashboard($("teacherSearchInput").value));

// ==================== Auto-Restore Session ====================
async function initApp() {
  initTheme();
  const savedUser = localStorage.getItem("aircon_session_user");
  if (!savedUser) return;

  showLoading("กำลังตรวจสอบสถานะการเข้าสู่ระบบ...");
  try {
    const snap = await getDoc(doc(db, "users", savedUser));
    if (snap.exists()) {
      currentUser = snap.data();
      hideLoading();
      enterAppAfterAuth();
    } else {
      localStorage.removeItem("aircon_session_user");
      hideLoading();
    }
  } catch (_) {
    hideLoading();
  }
}

initApp();