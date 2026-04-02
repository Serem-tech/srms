import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getFirestore, collection, addDoc, getDocs,
    deleteDoc, doc, updateDoc, query, where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDRMTzzWTjxEjQLnoQqYjxUOWmCsATCHs",
    authDomain: "student-result-system-cb1b3.firebaseapp.com",
    projectId: "student-result-system-cb1b3",
    storageBucket: "student-result-system-cb1b3.firebasestorage.app",
    messagingSenderId: "172722305215",
    appId: "1:172722305215:web:6f181388a9dbf7a2b0ee0a"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

/* ─────────────────────────────────────────
   STATE
───────────────────────────────────────── */
let currentRole = "admin";   // admin | lecturer | student
let currentUser = null;       // logged-in user data object

/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */
let toastTimer;
function toast(msg, type = "default") {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = "toast"; }, 3200);
}

function getGrade(marks) {
    if (marks >= 80) return "A+";
    if (marks >= 70) return "A";
    if (marks >= 60) return "B";
    if (marks >= 50) return "C";
    if (marks >= 40) return "D";
    return "F";
}

function calcGPA(results) {
    if (!results.length) return "0.00";
    let total = 0;
    results.forEach(r => {
        const g = getGrade(r.marks);
        if (g === "A+" || g === "A") total += 4;
        else if (g === "B") total += 3;
        else if (g === "C") total += 2;
        else if (g === "D") total += 1;
    });
    return (total / results.length).toFixed(2);
}

function esc(str) { return (str || "").replace(/'/g, "\\'"); }

function clearInputs(ids) {
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
}

function gradeBadge(grade) {
    const cls = grade.replace("+", "-plus");
    return `<span class="grade-badge grade-${cls}">${grade}</span>`;
}

function editIcon() {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
}

function deleteIcon() {
    return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19,6l-1,14H6L5,6"/><path d="M10,11v6M14,11v6"/><path d="M9,6V4h6v2"/></svg>`;
}

function actionCell(editFn, deleteArgs) {
    return `<td><div class="action-cell">
        ${editFn}
        <button class="btn-delete" onclick="deleteItem(${deleteArgs})">${deleteIcon()} Delete</button>
    </div></td>`;
}

/* ─────────────────────────────────────────
   ROLE SELECTOR (Auth)
───────────────────────────────────────── */
window.selectRole = function (role) {
    currentRole = role;
    document.querySelectorAll(".role-tab").forEach(t => t.classList.toggle("active", t.dataset.role === role));

    const titles = { admin: "Admin Sign In", lecturer: "Lecturer Sign In", student: "Student Sign In" };
    const regTitles = { admin: "Create Admin Account", lecturer: "Create Lecturer Account", student: "Create Student Account" };
    document.getElementById("loginTitle").textContent = titles[role];
    document.getElementById("registerTitle").textContent = regTitles[role];

    // Show/hide extra registration fields
    document.getElementById("studentRegFields").style.display  = role === "student"  ? "block" : "none";
    document.getElementById("lecturerRegFields").style.display = role === "lecturer" ? "block" : "none";

    // Admin has no public register
    document.getElementById("registerLink").style.display = role === "admin" ? "none" : "block";
};

window.showRegister = function () {
    document.getElementById("loginPanel").style.display = "none";
    document.getElementById("registerPanel").style.display = "block";
};

window.showLogin = function () {
    document.getElementById("registerPanel").style.display = "none";
    document.getElementById("loginPanel").style.display = "block";
};

/* ─────────────────────────────────────────
   REGISTER
───────────────────────────────────────── */
window.register = async function () {
    const name  = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const pass  = document.getElementById("regPassword").value;

    if (!name || !email || !pass) { toast("Please fill in all required fields", "error"); return; }

    try {
        if (currentRole === "student") {
            const regNo  = document.getElementById("regRegNo").value.trim();
            const course = document.getElementById("regCourse").value.trim();
            const dept   = document.getElementById("regDept").value.trim();
            const year   = document.getElementById("regYear").value.trim();
            if (!regNo) { toast("Registration number is required", "error"); return; }
            await addDoc(collection(db, "students"), { name, email, password: pass, reg: regNo, courseID: course, departmentID: dept, year });
            toast("Student account created! Please sign in.", "success");

        } else if (currentRole === "lecturer") {
            const dept = document.getElementById("regLecDept").value.trim();
            await addDoc(collection(db, "lecturers"), { name, email, password: pass, departmentID: dept });
            toast("Lecturer account created! Please sign in.", "success");

        } else {
            toast("Admin accounts can only be created by a system administrator.", "error");
            return;
        }
        showLogin();
    } catch (e) {
        console.error(e);
        toast("Registration failed. Try again.", "error");
    }
};

/* ─────────────────────────────────────────
   LOGIN
───────────────────────────────────────── */
window.login = async function () {
    const email = document.getElementById("loginEmail").value.trim();
    const pass  = document.getElementById("loginPassword").value;
    if (!email || !pass) { toast("Enter your email and password", "error"); return; }

    const collectionMap = { admin: "admins", lecturer: "lecturers", student: "students" };
    const col = collectionMap[currentRole];

    try {
        const snap = await getDocs(collection(db, col));
        let found = null;
        snap.forEach(d => {
            const data = d.data();
            if (data.email === email && data.password === pass) {
                found = { id: d.id, ...data };
            }
        });

        if (!found) { toast("Invalid email or password", "error"); return; }

        currentUser = found;
        document.getElementById("authScreen").style.display = "none";

        if (currentRole === "admin") {
            document.getElementById("adminDashboard").style.display = "flex";
            adminLoadAll();
        } else if (currentRole === "lecturer") {
            document.getElementById("lecturerDashboard").style.display = "flex";
            initLecturerDashboard();
        } else {
            document.getElementById("studentDashboard").style.display = "flex";
            initStudentDashboard();
        }
        toast(`Welcome back, ${found.name.split(" ")[0]}!`, "success");

    } catch (e) {
        console.error(e);
        toast("Login error. Please try again.", "error");
    }
};

window.logout = function () { location.reload(); };

/* ─────────────────────────────────────────
   ADMIN — NAVIGATION
───────────────────────────────────────── */
window.showAdminSection = function (id) {
    document.querySelectorAll("#adminDashboard .section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll("#adminDashboard .nav-item").forEach(b => b.classList.remove("active"));
    document.getElementById(`admin-${id}`).classList.add("active");
    document.querySelector(`#adminDashboard [data-section="${id}"]`)?.classList.add("active");
};

function adminLoadAll() {
    loadStudents(); loadLecturers(); loadCourses();
    loadDepartments(); loadUnits(); loadResults();
}

/* ─────────────────────────────────────────
   ADMIN — STUDENTS
───────────────────────────────────────── */
window.addStudent = async function () {
    const name   = document.getElementById("sName").value.trim();
    const reg    = document.getElementById("sReg").value.trim();
    const dept   = document.getElementById("sDept").value.trim();
    const course = document.getElementById("sCourse").value.trim();
    const year   = document.getElementById("sYear").value.trim();
    const email  = document.getElementById("sEmail").value.trim();
    if (!name || !reg) { toast("Name and Reg No are required", "error"); return; }
    try {
        await addDoc(collection(db, "students"), { name, reg, departmentID: dept, courseID: course, year, email, password: reg });
        clearInputs(["sName","sReg","sDept","sCourse","sYear","sEmail"]);
        document.getElementById("studentForm").classList.add("collapsed");
        toast("Student added successfully", "success");
        loadStudents();
    } catch (e) { console.error(e); toast("Failed to add student", "error"); }
};

async function loadStudents() {
    const tbody = document.getElementById("studentTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="6">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "students"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="6">No students found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => { tbody.innerHTML += buildStudentRow(d.id, d.data()); });
}

function buildStudentRow(id, data) {
    const editBtn = `<button class="btn-edit" onclick="editStudent('${id}','${esc(data.name)}','${esc(data.reg)}','${esc(data.departmentID)}','${esc(data.courseID)}','${esc(data.year)}','${esc(data.email)}')">${editIcon()} Edit</button>`;
    return `<tr>
        <td>${data.name}</td>
        <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:var(--gold)">${data.reg||"—"}</code></td>
        <td>${data.departmentID||"—"}</td><td>${data.courseID||"—"}</td><td>${data.year||"—"}</td>
        ${actionCell(editBtn, `'students','${id}'`)}
    </tr>`;
}

window.filterStudents = async function () {
    const q = document.getElementById("searchStudent").value.toLowerCase();
    const tbody = document.getElementById("studentTable");
    tbody.innerHTML = "";
    const snap = await getDocs(collection(db, "students"));
    let found = 0;
    snap.forEach(d => {
        const data = d.data();
        if ((data.name||"").toLowerCase().includes(q) || (data.reg||"").toLowerCase().includes(q)) {
            tbody.innerHTML += buildStudentRow(d.id, data); found++;
        }
    });
    if (!found) tbody.innerHTML = '<tr class="loading-row"><td colspan="6">No matching students</td></tr>';
};

window.editStudent = async function (id, name, reg, dept, course, year, email) {
    document.getElementById("sName").value   = name;
    document.getElementById("sReg").value    = reg;
    document.getElementById("sDept").value   = dept;
    document.getElementById("sCourse").value = course;
    document.getElementById("sYear").value   = year;
    document.getElementById("sEmail").value  = email;
    document.getElementById("studentForm").classList.remove("collapsed");
    if (confirm("Update this student record?")) {
        try {
            await updateDoc(doc(db, "students", id), {
                name: document.getElementById("sName").value.trim(),
                reg: document.getElementById("sReg").value.trim(),
                departmentID: document.getElementById("sDept").value.trim(),
                courseID: document.getElementById("sCourse").value.trim(),
                year: document.getElementById("sYear").value.trim(),
                email: document.getElementById("sEmail").value.trim()
            });
            clearInputs(["sName","sReg","sDept","sCourse","sYear","sEmail"]);
            document.getElementById("studentForm").classList.add("collapsed");
            toast("Student updated", "success"); loadStudents();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   ADMIN — LECTURERS
───────────────────────────────────────── */
window.addLecturer = async function () {
    const name = document.getElementById("lName").value.trim();
    const email = document.getElementById("lEmail").value.trim();
    const dept = document.getElementById("lDept").value.trim();
    const pass = document.getElementById("lPassword").value;
    if (!name || !email) { toast("Name and email are required", "error"); return; }
    try {
        await addDoc(collection(db, "lecturers"), { name, email, departmentID: dept, password: pass || "password123" });
        clearInputs(["lName","lEmail","lDept","lPassword"]);
        document.getElementById("lecturerForm").classList.add("collapsed");
        toast("Lecturer added", "success"); loadLecturers();
    } catch (e) { console.error(e); toast("Failed to add lecturer", "error"); }
};

async function loadLecturers() {
    const tbody = document.getElementById("lecturerTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="4">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "lecturers"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="4">No lecturers found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => {
        const data = d.data();
        const editBtn = `<button class="btn-edit" onclick="editLecturer('${d.id}','${esc(data.name)}','${esc(data.email)}','${esc(data.departmentID)}')">${editIcon()} Edit</button>`;
        tbody.innerHTML += `<tr>
            <td>${data.name}</td><td>${data.email||"—"}</td><td>${data.departmentID||"—"}</td>
            ${actionCell(editBtn, `'lecturers','${d.id}'`)}
        </tr>`;
    });
}

window.editLecturer = async function (id, name, email, dept) {
    document.getElementById("lName").value  = name;
    document.getElementById("lEmail").value = email;
    document.getElementById("lDept").value  = dept;
    document.getElementById("lecturerForm").classList.remove("collapsed");
    if (confirm("Update this lecturer?")) {
        try {
            await updateDoc(doc(db, "lecturers", id), {
                name: document.getElementById("lName").value.trim(),
                email: document.getElementById("lEmail").value.trim(),
                departmentID: document.getElementById("lDept").value.trim()
            });
            clearInputs(["lName","lEmail","lDept","lPassword"]);
            document.getElementById("lecturerForm").classList.add("collapsed");
            toast("Lecturer updated", "success"); loadLecturers();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   ADMIN — COURSES
───────────────────────────────────────── */
window.addCourse = async function () {
    const name = document.getElementById("cName").value.trim();
    const dept = document.getElementById("cDept").value.trim();
    if (!name) { toast("Course name required", "error"); return; }
    try {
        await addDoc(collection(db, "courses"), { name, departmentID: dept });
        clearInputs(["cName","cDept"]);
        document.getElementById("courseForm").classList.add("collapsed");
        toast("Course added", "success"); loadCourses();
    } catch (e) { console.error(e); toast("Failed to add course", "error"); }
};

async function loadCourses() {
    const tbody = document.getElementById("courseTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="3">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "courses"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="3">No courses found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => {
        const data = d.data();
        const editBtn = `<button class="btn-edit" onclick="editCourse('${d.id}','${esc(data.name)}','${esc(data.departmentID)}')">${editIcon()} Edit</button>`;
        tbody.innerHTML += `<tr>
            <td>${data.name}</td><td>${data.departmentID||"—"}</td>
            ${actionCell(editBtn, `'courses','${d.id}'`)}
        </tr>`;
    });
}

window.editCourse = async function (id, name, dept) {
    document.getElementById("cName").value = name;
    document.getElementById("cDept").value = dept;
    document.getElementById("courseForm").classList.remove("collapsed");
    if (confirm("Update this course?")) {
        try {
            await updateDoc(doc(db, "courses", id), {
                name: document.getElementById("cName").value.trim(),
                departmentID: document.getElementById("cDept").value.trim()
            });
            clearInputs(["cName","cDept"]);
            document.getElementById("courseForm").classList.add("collapsed");
            toast("Course updated", "success"); loadCourses();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   ADMIN — DEPARTMENTS
───────────────────────────────────────── */
window.addDepartment = async function () {
    const name = document.getElementById("dName").value.trim();
    if (!name) { toast("Department name required", "error"); return; }
    try {
        await addDoc(collection(db, "departments"), { name });
        clearInputs(["dName"]);
        document.getElementById("deptForm").classList.add("collapsed");
        toast("Department added", "success"); loadDepartments();
    } catch (e) { console.error(e); toast("Failed to add department", "error"); }
};

async function loadDepartments() {
    const tbody = document.getElementById("deptTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="2">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "departments"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="2">No departments found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => {
        const data = d.data();
        const editBtn = `<button class="btn-edit" onclick="editDepartment('${d.id}','${esc(data.name)}')">${editIcon()} Edit</button>`;
        tbody.innerHTML += `<tr><td>${data.name}</td>${actionCell(editBtn, `'departments','${d.id}'`)}</tr>`;
    });
}

window.editDepartment = async function (id, name) {
    document.getElementById("dName").value = name;
    document.getElementById("deptForm").classList.remove("collapsed");
    if (confirm("Update this department?")) {
        try {
            await updateDoc(doc(db, "departments", id), { name: document.getElementById("dName").value.trim() });
            clearInputs(["dName"]);
            document.getElementById("deptForm").classList.add("collapsed");
            toast("Department updated", "success"); loadDepartments();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   ADMIN — UNITS
───────────────────────────────────────── */
window.addUnit = async function () {
    const name     = document.getElementById("uName").value.trim();
    const code     = document.getElementById("uCode").value.trim();
    const course   = document.getElementById("uCourse").value.trim();
    const semester = document.getElementById("uSemester").value.trim();
    if (!name) { toast("Unit name required", "error"); return; }
    try {
        await addDoc(collection(db, "units"), { name, code, courseID: course, semesterID: semester });
        clearInputs(["uName","uCode","uCourse","uSemester"]);
        document.getElementById("unitForm").classList.add("collapsed");
        toast("Unit added", "success"); loadUnits();
    } catch (e) { console.error(e); toast("Failed to add unit", "error"); }
};

async function loadUnits() {
    const tbody = document.getElementById("unitTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="5">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "units"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="5">No units found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => {
        const data = d.data();
        const editBtn = `<button class="btn-edit" onclick="editUnit('${d.id}','${esc(data.name)}','${esc(data.code)}','${esc(data.courseID)}','${esc(data.semesterID)}')">${editIcon()} Edit</button>`;
        tbody.innerHTML += `<tr>
            <td>${data.name}</td>
            <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:var(--gold)">${data.code||"—"}</code></td>
            <td>${data.courseID||"—"}</td><td>${data.semesterID||"—"}</td>
            ${actionCell(editBtn, `'units','${d.id}'`)}
        </tr>`;
    });
}

window.editUnit = async function (id, name, code, course, semester) {
    document.getElementById("uName").value     = name;
    document.getElementById("uCode").value     = code;
    document.getElementById("uCourse").value   = course;
    document.getElementById("uSemester").value = semester;
    document.getElementById("unitForm").classList.remove("collapsed");
    if (confirm("Update this unit?")) {
        try {
            await updateDoc(doc(db, "units", id), {
                name: document.getElementById("uName").value.trim(),
                code: document.getElementById("uCode").value.trim(),
                courseID: document.getElementById("uCourse").value.trim(),
                semesterID: document.getElementById("uSemester").value.trim()
            });
            clearInputs(["uName","uCode","uCourse","uSemester"]);
            document.getElementById("unitForm").classList.add("collapsed");
            toast("Unit updated", "success"); loadUnits();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   ADMIN — RESULTS
───────────────────────────────────────── */
window.addResult = async function () {
    const reg      = document.getElementById("rReg").value.trim();
    const unit     = document.getElementById("rUnit").value.trim();
    const marks    = Number(document.getElementById("rMarks").value);
    const semester = document.getElementById("rSemester").value.trim();
    if (!reg || !unit) { toast("Reg No and Unit are required", "error"); return; }
    if (isNaN(marks) || marks < 0 || marks > 100) { toast("Marks must be 0–100", "error"); return; }
    const grade = getGrade(marks);
    try {
        await addDoc(collection(db, "results"), { studentID: reg, unitID: unit, marks, grade, semesterID: semester });
        clearInputs(["rReg","rUnit","rMarks","rSemester"]);
        document.getElementById("resultForm").classList.add("collapsed");
        toast("Result recorded", "success"); loadResults();
    } catch (e) { console.error(e); toast("Failed to add result", "error"); }
};

async function loadResults() {
    const tbody = document.getElementById("resultTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="6">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "results"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="6">No results found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => { tbody.innerHTML += buildResultRow(d.id, d.data()); });
}

function buildResultRow(id, data) {
    const editBtn = `<button class="btn-edit" onclick="editResult('${id}','${esc(data.studentID)}','${esc(data.unitID)}','${data.marks}','${esc(data.semesterID)}')">${editIcon()} Edit</button>`;
    return `<tr>
        <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:var(--gold)">${data.studentID||"—"}</code></td>
        <td>${data.unitID||"—"}</td><td>${data.marks}</td>
        <td>${gradeBadge(data.grade)}</td><td>${data.semesterID||"—"}</td>
        ${actionCell(editBtn, `'results','${id}'`)}
    </tr>`;
}

window.filterResults = async function () {
    const q = document.getElementById("searchResult").value.toLowerCase();
    const tbody = document.getElementById("resultTable");
    tbody.innerHTML = "";
    const snap = await getDocs(collection(db, "results"));
    let found = 0;
    snap.forEach(d => {
        const data = d.data();
        if ((data.studentID||"").toLowerCase().includes(q) || (data.unitID||"").toLowerCase().includes(q)) {
            tbody.innerHTML += buildResultRow(d.id, data); found++;
        }
    });
    if (!found) tbody.innerHTML = '<tr class="loading-row"><td colspan="6">No matching results</td></tr>';
};

window.editResult = async function (id, reg, unit, marks, semester) {
    document.getElementById("rReg").value      = reg;
    document.getElementById("rUnit").value     = unit;
    document.getElementById("rMarks").value    = marks;
    document.getElementById("rSemester").value = semester;
    document.getElementById("resultForm").classList.remove("collapsed");
    if (confirm("Update this result?")) {
        const newMarks = Number(document.getElementById("rMarks").value);
        try {
            await updateDoc(doc(db, "results", id), {
                studentID:  document.getElementById("rReg").value.trim(),
                unitID:     document.getElementById("rUnit").value.trim(),
                marks: newMarks, grade: getGrade(newMarks),
                semesterID: document.getElementById("rSemester").value.trim()
            });
            clearInputs(["rReg","rUnit","rMarks","rSemester"]);
            document.getElementById("resultForm").classList.add("collapsed");
            toast("Result updated", "success"); loadResults();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   ADMIN — RESULT SLIP
───────────────────────────────────────── */
window.loadSlip = async function () {
    const reg = document.getElementById("slipRegNo").value.trim().toUpperCase();
    const container = document.getElementById("slipContainer");
    container.innerHTML = "";
    if (!reg) return;
    const snap = await getDocs(collection(db, "results"));
    let results = [];
    snap.forEach(d => {
        const data = d.data();
        if ((data.studentID||"").toUpperCase() === reg) results.push(data);
    });
    container.innerHTML = buildSlipHTML(reg, results);
};

function buildSlipHTML(reg, results) {
    if (!results.length) return `<div class="slip-card"><div class="slip-empty">No results found for <strong>${reg}</strong></div></div>`;
    const gpa = calcGPA(results);
    const rows = results.map(r => `<tr><td>${r.unitID||"—"}</td><td>${r.marks}</td><td>${gradeBadge(r.grade)}</td><td>${r.semesterID||"—"}</td></tr>`).join("");
    return `<div class="slip-card">
        <div class="slip-card-header">
            <div class="slip-title">Academic Transcript</div>
            <div class="slip-reg">${reg}</div>
        </div>
        <div class="slip-gpa">
            <div><div class="gpa-value">${gpa}</div><div class="gpa-label">Cumulative GPA</div></div>
            <div style="text-align:right;color:var(--text-muted);font-size:13px">${results.length} unit${results.length !== 1 ? "s" : ""} recorded</div>
        </div>
        <div class="table-wrap" style="border:none;border-radius:0">
            <table>
                <thead><tr><th>Unit</th><th>Marks</th><th>Grade</th><th>Semester</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
    </div>`;
}

/* ─────────────────────────────────────────
   DELETE (shared)
───────────────────────────────────────── */
window.deleteItem = async function (col, id) {
    if (confirm("Delete this record? This cannot be undone.")) {
        try {
            await deleteDoc(doc(db, col, id));
            toast("Record deleted", "success");
            adminLoadAll();
        } catch (e) { console.error(e); toast("Delete failed", "error"); }
    }
};

/* ─────────────────────────────────────────
   LECTURER DASHBOARD
───────────────────────────────────────── */
window.showLecturerSection = function (id) {
    document.querySelectorAll("#lecturerDashboard .section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll("#lecturerDashboard .nav-item").forEach(b => b.classList.remove("active"));
    document.getElementById(`lec-${id}`).classList.add("active");
    document.querySelector(`#lecturerDashboard [data-section="${id}"]`)?.classList.add("active");
};

async function initLecturerDashboard() {
    // Sidebar user info
    const info = document.getElementById("lecturerSidebarInfo");
    info.innerHTML = `<div class="user-name">${currentUser.name}</div><div class="user-email">${currentUser.email}</div>`;

    await loadLecturerUnits();
    await loadLecturerAllStudents();
    await loadLecturerResults();
    renderLecturerProfile();
}

async function loadLecturerUnits() {
    const tbody = document.getElementById("lecturerUnitsTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="4">Loading…</td></tr>';
    // Show all units (in a real system, filter by lecturer's assigned units)
    const snap = await getDocs(collection(db, "units"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="4">No units assigned</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => {
        const data = d.data();
        tbody.innerHTML += `<tr>
            <td>${data.name}</td>
            <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:#7cb8f8">${data.code||"—"}</code></td>
            <td>${data.courseID||"—"}</td><td>${data.semesterID||"—"}</td>
        </tr>`;
    });
}

async function loadLecturerAllStudents() {
    const tbody = document.getElementById("lecStudentsTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="4">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "students"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="4">No students found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => {
        const data = d.data();
        tbody.innerHTML += `<tr>
            <td>${data.name}</td>
            <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:#7cb8f8">${data.reg||"—"}</code></td>
            <td>${data.courseID||"—"}</td><td>${data.year||"—"}</td>
        </tr>`;
    });
}

window.lecFilterStudents = async function () {
    const q = document.getElementById("lecSearchStudent").value.toLowerCase();
    const tbody = document.getElementById("lecStudentsTable");
    tbody.innerHTML = "";
    const snap = await getDocs(collection(db, "students"));
    let found = 0;
    snap.forEach(d => {
        const data = d.data();
        if ((data.name||"").toLowerCase().includes(q) || (data.reg||"").toLowerCase().includes(q)) {
            tbody.innerHTML += `<tr>
                <td>${data.name}</td>
                <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:#7cb8f8">${data.reg||"—"}</code></td>
                <td>${data.courseID||"—"}</td><td>${data.year||"—"}</td>
            </tr>`; found++;
        }
    });
    if (!found) tbody.innerHTML = '<tr class="loading-row"><td colspan="4">No matching students</td></tr>';
};

async function loadLecturerResults() {
    const tbody = document.getElementById("lecResultTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="6">Loading…</td></tr>';
    const snap = await getDocs(collection(db, "results"));
    if (snap.empty) { tbody.innerHTML = '<tr class="loading-row"><td colspan="6">No results found</td></tr>'; return; }
    tbody.innerHTML = "";
    snap.forEach(d => { tbody.innerHTML += buildLecResultRow(d.id, d.data()); });
}

function buildLecResultRow(id, data) {
    const editBtn = `<button class="btn-edit" onclick="lecEditResult('${id}','${esc(data.studentID)}','${esc(data.unitID)}','${data.marks}','${esc(data.semesterID)}')">${editIcon()} Edit</button>`;
    return `<tr>
        <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:#7cb8f8">${data.studentID||"—"}</code></td>
        <td>${data.unitID||"—"}</td><td>${data.marks}</td>
        <td>${gradeBadge(data.grade)}</td><td>${data.semesterID||"—"}</td>
        <td><div class="action-cell">${editBtn}</div></td>
    </tr>`;
}

window.lecAddResult = async function () {
    const reg      = document.getElementById("lrReg").value.trim();
    const unit     = document.getElementById("lrUnit").value.trim();
    const marks    = Number(document.getElementById("lrMarks").value);
    const semester = document.getElementById("lrSemester").value.trim();
    if (!reg || !unit) { toast("Reg No and Unit are required", "error"); return; }
    if (isNaN(marks) || marks < 0 || marks > 100) { toast("Marks must be 0–100", "error"); return; }
    const grade = getGrade(marks);
    try {
        await addDoc(collection(db, "results"), { studentID: reg, unitID: unit, marks, grade, semesterID: semester, lecturerID: currentUser.id });
        clearInputs(["lrReg","lrUnit","lrMarks","lrSemester"]);
        document.getElementById("lecResultForm").classList.add("collapsed");
        toast("Result recorded", "success"); loadLecturerResults();
    } catch (e) { console.error(e); toast("Failed to add result", "error"); }
};

window.lecFilterResults = async function () {
    const q = document.getElementById("lecSearchResult").value.toLowerCase();
    const tbody = document.getElementById("lecResultTable");
    tbody.innerHTML = "";
    const snap = await getDocs(collection(db, "results"));
    let found = 0;
    snap.forEach(d => {
        const data = d.data();
        if ((data.studentID||"").toLowerCase().includes(q) || (data.unitID||"").toLowerCase().includes(q)) {
            tbody.innerHTML += buildLecResultRow(d.id, data); found++;
        }
    });
    if (!found) tbody.innerHTML = '<tr class="loading-row"><td colspan="6">No matching results</td></tr>';
};

window.lecEditResult = async function (id, reg, unit, marks, semester) {
    document.getElementById("lrReg").value      = reg;
    document.getElementById("lrUnit").value     = unit;
    document.getElementById("lrMarks").value    = marks;
    document.getElementById("lrSemester").value = semester;
    document.getElementById("lecResultForm").classList.remove("collapsed");
    if (confirm("Update this result?")) {
        const newMarks = Number(document.getElementById("lrMarks").value);
        try {
            await updateDoc(doc(db, "results", id), {
                studentID:  document.getElementById("lrReg").value.trim(),
                unitID:     document.getElementById("lrUnit").value.trim(),
                marks: newMarks, grade: getGrade(newMarks),
                semesterID: document.getElementById("lrSemester").value.trim()
            });
            clearInputs(["lrReg","lrUnit","lrMarks","lrSemester"]);
            document.getElementById("lecResultForm").classList.add("collapsed");
            toast("Result updated", "success"); loadLecturerResults();
        } catch (e) { console.error(e); toast("Update failed", "error"); }
    }
};

function renderLecturerProfile() {
    const u = currentUser;
    document.getElementById("lecturerProfileCard").innerHTML = `
        <div class="profile-avatar">${(u.name||"L")[0].toUpperCase()}</div>
        <div class="profile-name">${u.name}</div>
        <div class="profile-role">Lecturer</div>
        <div class="profile-fields">
            <div class="profile-field"><div class="profile-field-label">Email</div><div class="profile-field-value">${u.email||"—"}</div></div>
            <div class="profile-field"><div class="profile-field-label">Department ID</div><div class="profile-field-value">${u.departmentID||"—"}</div></div>
        </div>`;
}

/* ─────────────────────────────────────────
   STUDENT DASHBOARD
───────────────────────────────────────── */
window.showStudentSection = function (id) {
    document.querySelectorAll("#studentDashboard .section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll("#studentDashboard .nav-item").forEach(b => b.classList.remove("active"));
    document.getElementById(`stu-${id}`).classList.add("active");
    document.querySelector(`#studentDashboard [data-section="${id}"]`)?.classList.add("active");
};

async function initStudentDashboard() {
    const info = document.getElementById("studentSidebarInfo");
    info.innerHTML = `<div class="user-name">${currentUser.name}</div><div class="user-email">${currentUser.reg||currentUser.email}</div>`;

    await loadStudentResults();
    await loadStudentUnits();
    renderStudentProfile();
    renderStudentSlip();
}

async function loadStudentResults() {
    const reg = (currentUser.reg || "").toUpperCase();
    const tbody = document.getElementById("studentResultsTable");
    const statsBar = document.getElementById("studentStatsBar");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="4">Loading…</td></tr>';

    const snap = await getDocs(collection(db, "results"));
    let results = [];
    snap.forEach(d => {
        const data = d.data();
        if ((data.studentID||"").toUpperCase() === reg) results.push(data);
    });

    if (!results.length) {
        tbody.innerHTML = '<tr class="loading-row"><td colspan="4">No results found yet</td></tr>';
        statsBar.innerHTML = "";
        return;
    }

    const gpa = calcGPA(results);
    const best = results.reduce((a, b) => a.marks > b.marks ? a : b);
    const avg  = (results.reduce((s, r) => s + r.marks, 0) / results.length).toFixed(1);

    statsBar.innerHTML = `
        <div class="stat-card"><div class="stat-value">${gpa}</div><div class="stat-label">Cumulative GPA</div></div>
        <div class="stat-card"><div class="stat-value">${avg}</div><div class="stat-label">Average Marks</div></div>
        <div class="stat-card"><div class="stat-value">${results.length}</div><div class="stat-label">Units Taken</div></div>
        <div class="stat-card"><div class="stat-value">${best.marks}</div><div class="stat-label">Best Score</div></div>`;

    tbody.innerHTML = "";
    results.forEach(r => {
        tbody.innerHTML += `<tr>
            <td>${r.unitID||"—"}</td><td>${r.marks}</td>
            <td>${gradeBadge(r.grade)}</td><td>${r.semesterID||"—"}</td>
        </tr>`;
    });
}

async function loadStudentUnits() {
    const tbody = document.getElementById("studentUnitsTable");
    tbody.innerHTML = '<tr class="loading-row"><td colspan="3">Loading…</td></tr>';
    const courseID = currentUser.courseID || "";
    const snap = await getDocs(collection(db, "units"));
    let rows = "";
    snap.forEach(d => {
        const data = d.data();
        // Show units matching student's courseID, or all if not set
        if (!courseID || data.courseID === courseID) {
            rows += `<tr>
                <td>${data.name}</td>
                <td><code style="font-family:'DM Mono',monospace;font-size:12px;color:#86efac">${data.code||"—"}</code></td>
                <td>${data.semesterID||"—"}</td>
            </tr>`;
        }
    });
    tbody.innerHTML = rows || '<tr class="loading-row"><td colspan="3">No units found for your course</td></tr>';
}

async function renderStudentSlip() {
    const reg = (currentUser.reg || "").toUpperCase();
    const container = document.getElementById("studentSlipContainer");
    if (!reg) { container.innerHTML = '<div class="slip-empty">No registration number on your account.</div>'; return; }
    const snap = await getDocs(collection(db, "results"));
    let results = [];
    snap.forEach(d => {
        const data = d.data();
        if ((data.studentID||"").toUpperCase() === reg) results.push(data);
    });
    container.innerHTML = buildSlipHTML(reg, results);
}

function renderStudentProfile() {
    const u = currentUser;
    document.getElementById("studentProfileCard").innerHTML = `
        <div class="profile-avatar">${(u.name||"S")[0].toUpperCase()}</div>
        <div class="profile-name">${u.name}</div>
        <div class="profile-role">Student</div>
        <div class="profile-fields">
            <div class="profile-field"><div class="profile-field-label">Registration No</div><div class="profile-field-value">${u.reg||"—"}</div></div>
            <div class="profile-field"><div class="profile-field-label">Email</div><div class="profile-field-value">${u.email||"—"}</div></div>
            <div class="profile-field"><div class="profile-field-label">Course ID</div><div class="profile-field-value">${u.courseID||"—"}</div></div>
            <div class="profile-field"><div class="profile-field-label">Department ID</div><div class="profile-field-value">${u.departmentID||"—"}</div></div>
            <div class="profile-field"><div class="profile-field-label">Year of Study</div><div class="profile-field-value">Year ${u.year||"—"}</div></div>
        </div>`;
}