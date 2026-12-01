
const API_URL = "http://localhost:5000/api";
const taskForm = document.getElementById("taskForm");
const taskTitle = document.getElementById("taskTitle");
const taskDescription = document.getElementById("taskDescription");
const taskDate = document.getElementById("taskDate");
const taskStatus = document.getElementById("taskStatus");
const taskList = document.getElementById("taskList");

let tasks = [];
let currentFilter = "all";
let editingTaskId = null;
let currentUser = null;

// API helper
async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Request failed");
    }

    return result;
}

// Create login/signup screen
function showAuth() {
    const dashboard = document.querySelector(".dashboard");
    if (dashboard) dashboard.style.display = "none";

    let authBox = document.getElementById("authBox");

    if (!authBox) {
        authBox = document.createElement("div");
        authBox.id = "authBox";
        document.body.appendChild(authBox);
    }

    authBox.style.position = "fixed";
    authBox.style.inset = "0";
    authBox.style.zIndex = "99999";
    authBox.style.background = "#f3f4f6";
    authBox.style.display = "flex";
    authBox.style.justifyContent = "center";
    authBox.style.alignItems = "center";
    authBox.style.display = "flex";

    authBox.innerHTML = `
        <div class="auth-card">
            <h1>TaskFlow</h1>
            <p>Organize your tasks and stay productive.</p>

            <div class="auth-tabs">
                <button id="loginTab" class="auth-tab active">Login</button>
                <button id="signupTab" class="auth-tab">Signup</button>
            </div>

            <form id="authForm">
                <input
                    type="text"
                    id="authUsername"
                    placeholder="Username"
                    required
                >

                <input
                    type="password"
                    id="authPassword"
                    placeholder="Password (minimum 6 characters)"
                    required
                >

                <button type="submit" id="authSubmit">Login</button>
            </form>

            <p id="authMessage"></p>
        </div>
    `;

    let mode = "login";

    const authForm = document.getElementById("authForm");
    const authMessage = document.getElementById("authMessage");

    document.getElementById("loginTab").onclick = () => {
        mode = "login";
        updateAuthMode();
    };

    document.getElementById("signupTab").onclick = () => {
        mode = "signup";
        updateAuthMode();
    };

    function updateAuthMode() {
        document.getElementById("loginTab").classList.toggle(
            "active", mode === "login"
        );

        document.getElementById("signupTab").classList.toggle(
            "active", mode === "signup"
        );

        document.getElementById("authSubmit").textContent =
            mode === "login" ? "Login" : "Create Account";

        authMessage.textContent = "";
    }

    authForm.onsubmit = async (event) => {
        event.preventDefault();

        const username = document.getElementById("authUsername").value.trim();
        const password = document.getElementById("authPassword").value;

        try {
            if (mode === "signup") {
                await apiRequest("/signup", {
                    method: "POST",
                    body: JSON.stringify({ username, password })
                });

                authMessage.style.color = "green";
                authMessage.textContent = "Account created! Please login.";

                mode = "login";
                updateAuthMode();
                authMessage.textContent = "Account created! Please login.";
                authMessage.style.color = "green";
            } else {
                const result = await apiRequest("/login", {
                    method: "POST",
                    body: JSON.stringify({ username, password })
                });

                currentUser = result.username;
                authBox.style.display = "none";
                document.querySelector(".dashboard").style.display = "";
                updateUserDisplay();
                await loadTasks();
            }
        } catch (error) {
            authMessage.style.color = "red";
            authMessage.textContent = error.message;
        }
    };
}

// Display username
function updateUserDisplay() {
    let profile = document.querySelector(".profile");

    if (!profile) {
        profile = document.createElement("div");
        profile.className = "profile";
        document.querySelector(".main-content").prepend(profile);
    }

    profile.innerHTML = `
        <span>Welcome, ${escapeHTML(currentUser)}</span>
        <button id="logoutBtn">Logout</button>
    `;

    document.getElementById("logoutBtn").onclick = async () => {
        try {
            await apiRequest("/logout", { method: "POST" });
        } catch (error) {
            console.error(error);
        }

        tasks = [];
        currentUser = null;
        showAuth();
    };
}

// Load tasks
async function loadTasks() {
    try {
        tasks = await apiRequest("/tasks");
        renderTasks();
    } catch (error) {
        if (error.message === "Login required") {
            showAuth();
        } else {
            taskList.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to load tasks</h3>
                    <p>${escapeHTML(error.message)}</p>
                </div>
            `;
        }
    }
}

// Dashboard counts
function updateDashboard() {
    document.getElementById("totalTasks").textContent = tasks.length;

    document.getElementById("pendingTasks").textContent =
        tasks.filter(task => task.status === "pending").length;

    document.getElementById("progressTasks").textContent =
        tasks.filter(task => task.status === "progress").length;

    document.getElementById("completedTasks").textContent =
        tasks.filter(task => task.status === "completed").length;
}

// Escape HTML
function escapeHTML(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[character]));
}

// Render tasks
function renderTasks() {
    updateDashboard();

    const filteredTasks = currentFilter === "all"
        ? tasks
        : tasks.filter(task => task.status === currentFilter);

    if (filteredTasks.length === 0) {
        taskList.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">✓</div>
                <h3>No tasks found</h3>
                <p>Add a task or change your filter.</p>
            </div>
        `;
        return;
    }

    taskList.innerHTML = filteredTasks.map(task => `
        <div class="task-card">
            <div class="task-card-content">
                <div class="task-details">
                    <h3>${escapeHTML(task.title)}</h3>

                    ${task.description
                        ? `<p>${escapeHTML(task.description)}</p>`
                        : ""}

                    ${task.date
                        ? `<span class="task-date">📅 ${escapeHTML(task.date)}</span>`
                        : ""}
                </div>

                <div class="task-actions">
                    <select class="status-select"
                        onchange="changeStatus(${task.id}, this.value)">
                        <option value="pending" ${task.status === "pending" ? "selected" : ""}>Pending</option>
                        <option value="progress" ${task.status === "progress" ? "selected" : ""}>In Progress</option>
                        <option value="completed" ${task.status === "completed" ? "selected" : ""}>Completed</option>
                    </select>

                    <button class="edit-btn" onclick="editTask(${task.id})">Edit</button>
                    <button class="delete-btn" onclick="deleteTask(${task.id})">Delete</button>
                </div>
            </div>
        </div>
    `).join("");
}

// Add/update task
taskForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const data = {
        title: taskTitle.value.trim(),
        description: taskDescription.value.trim(),
        date: taskDate.value,
        status: taskStatus.value
    };

    if (!data.title) return;

    try {
        await apiRequest(
            editingTaskId !== null
                ? `/tasks/${editingTaskId}`
                : "/tasks",
            {
                method: editingTaskId !== null ? "PUT" : "POST",
                body: JSON.stringify(data)
            }
        );

        editingTaskId = null;
        document.querySelector(".add-btn").textContent = "+ Add Task";
        taskForm.reset();

        await loadTasks();
    } catch (error) {
        alert(error.message);
    }
});

// Edit task
function editTask(id) {
    const task = tasks.find(task => task.id === id);
    if (!task) return;

    taskTitle.value = task.title;
    taskDescription.value = task.description || "";
    taskDate.value = task.date || "";
    taskStatus.value = task.status;

    editingTaskId = id;
    document.querySelector(".add-btn").textContent = "Update Task";

    taskTitle.focus();
    taskForm.scrollIntoView({ behavior: "smooth", block: "center" });
}

// Delete
async function deleteTask(id) {
    if (!confirm("Are you sure you want to delete this task?")) return;

    try {
        await apiRequest(`/tasks/${id}`, { method: "DELETE" });
        await loadTasks();
    } catch (error) {
        alert(error.message);
    }
}

// Status update
async function changeStatus(id, status) {
    const task = tasks.find(task => task.id === id);
    if (!task) return;

    try {
        await apiRequest(`/tasks/${id}`, {
            method: "PUT",
            body: JSON.stringify({
                title: task.title,
                description: task.description || "",
                date: task.date || "",
                status
            })
        });

        await loadTasks();
    } catch (error) {
        alert(error.message);
    }
}

// Filters
document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", function(event) {
        event.preventDefault();

        document.querySelectorAll(".nav-link").forEach(item =>
            item.classList.remove("active")
        );

        this.classList.add("active");
        currentFilter = this.dataset.filter;

        renderTasks();
    });
});

// Start
async function startApp() {
    try {
        const result = await apiRequest("/me");
        currentUser = result.username;
        document.querySelector(".dashboard").style.display = "";
        updateUserDisplay();
        await loadTasks();
    } catch (error) {
        showAuth();
    }
}

startApp();
