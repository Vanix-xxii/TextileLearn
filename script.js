document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    // --------------------------------------------------
    // DOM REFERENCES & STORAGE KEYS
    // --------------------------------------------------

    const navLinks = document.querySelectorAll(".sidebar-nav a.nav-link:not([href='#settings'])");
    const pageTitle = document.getElementById("page-title");
    const pageDescription = document.getElementById("page-description");
    const pageContent = document.getElementById("page-content");
    const authScreen = document.getElementById("auth-screen");
    const appContainer = document.getElementById("app-container");
    const themeToggleBtn = document.getElementById("theme-toggle-btn");
    const headerUser = document.getElementById("header-user");
    const toastContainer = document.getElementById("toast-container");
    const syncStatus = document.getElementById("sync-status");
    const appDialog = document.getElementById("app-dialog");
    const appDialogForm = document.getElementById("app-dialog-form");
    const appDialogTitle = document.getElementById("app-dialog-title");
    const appDialogDescription = document.getElementById("app-dialog-description");
    const appDialogFields = document.getElementById("app-dialog-fields");
    const appDialogSubmit = document.getElementById("app-dialog-submit");

    // Sidebar Mobile Toggle Elements
    const sidebar = document.getElementById("sidebar");
    const sidebarBackdrop = document.getElementById("sidebar-backdrop");
    const mobileMenuBtn = document.getElementById("mobile-menu-btn");
    const closeSidebarBtn = document.getElementById("close-sidebar-btn");
    const profileMenuTrigger = document.getElementById("profile-menu-trigger");
    const profileMenu = document.getElementById("profile-menu");
    const profileMenuName = document.getElementById("profile-menu-name");
    const profileMenuRole = document.getElementById("profile-menu-role");
    const profileMenuAvatar = document.getElementById("profile-menu-avatar");
    const headerProfileAvatar = document.getElementById("header-profile-avatar");

    // Notification Bell Elements
    const notificationWrapper = document.getElementById("notification-wrapper");
    const notificationBellBtn = document.getElementById("notification-bell-btn");
    const notificationBadge = document.getElementById("notification-badge");
    const notificationDropdown = document.getElementById("notification-dropdown");
    const notificationDropdownList = document.getElementById("notification-dropdown-list");
    const markAllReadBtn = document.getElementById("mark-all-read-btn");
    const viewAllNotificationsLink = document.getElementById("view-all-notifications-link");

    const STORAGE_KEYS = {
        programs: "textilelearn_programs",
        participants: "textilelearn_participants",
        registrations: "textilelearn_registrations",
        attendance: "textilelearn_attendance",
        schedules: "textilelearn_schedules",
        announcements: "textilelearn_announcements",
        users: "textilelearn_users",
        agencies: "textilelearn_agencies",
        governance: "textilelearn_governance",
        assessments: "textilelearn_assessments",
        completions: "textilelearn_completions",
        currentUser: "textilelearn_current_user",
        systemSettings: "textilelearn_system_settings",
        notificationSettings: "textilelearn_notification_settings",
        profilePhotos: "textilelearn_profile_photos",
        theme: "textilelearn_theme"
    };

    const SUPABASE_URL = "https://wiyqqkjyadplttvlzxlj.supabase.co";
    const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_yUgcOalz7VWbCpLdorumIQ_AMMs-E9G";
    const ADMIN_EMAIL = "jovan@gmail.com";
    const supabaseClient = window.supabase && typeof window.supabase.createClient === "function"
        ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
        : null;

    // These pages contain Admin-only management features.
    const ADMIN_ONLY_PAGES = new Set([
        "reports",
        "users"
    ]);

    let currentUser = null;
    let currentSession = null;
    let notificationRealtimeChannel = null;
    let notificationRealtimeUserId = null;
    let activityRealtimeChannel = null;
    let activityRealtimeUserId = null;
    let activePageName = "dashboard";
    let activitySearchQuery = "";
    let activityTypeFilter = "all";
    let workspaceRefreshTimer = null;
    let pendingSyncOperations = 0;
    let sharedRecordSavePending = false;
    let globalNotificationSettings = { email: true, sms: false, system: true };
    let personalNotificationSettings = { system: true, sound: true };
    const recordRowsByCollection = new Map();
    const profileActivityRows = new Map();
    const profilePhotoUrls = new Map();
    let qrScanner = null;
    let scannerLibraryLoading = null;
    let dashboardChartInstance = null;
    let activeDialogResolve = null;
    let attendanceProcessing = false;
    let notificationAudioContext = null;
    let registrationStatusFilter = "";

    // --------------------------------------------------
    // MOBILE SIDEBAR CONTROLS
    // --------------------------------------------------

    function openMobileSidebar() {
        if (sidebar) sidebar.classList.add("open");
        if (sidebarBackdrop) sidebarBackdrop.hidden = false;
    }

    function closeMobileSidebar() {
        if (sidebar) sidebar.classList.remove("open");
        if (sidebarBackdrop) sidebarBackdrop.hidden = true;
    }

    function getUserInitials(user) {
        return String(user.name || user.email || "TL")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part.charAt(0).toUpperCase())
            .join("");
    }

    function getProfilePhoto(user) {
        if (!user) return "";
        if (user.id && profilePhotoUrls.has(user.id)) {
            return profilePhotoUrls.get(user.id);
        }
        if (!user.email) return "";
        const photos = loadObjectData(STORAGE_KEYS.profilePhotos, {});
        const photo = photos[user.email.toLowerCase()];
        return typeof photo === "string" && photo.startsWith("data:image/jpeg;base64,")
            ? photo
            : "";
    }

    function getProfileAvatarMarkup(user, className) {
        const photo = getProfilePhoto(user);
        const content = photo
            ? `<img src="${escapeHTML(photo)}" alt="">`
            : `<span>${escapeHTML(getUserInitials(user))}</span>`;
        return `<div class="${className}" aria-hidden="true">${content}</div>`;
    }

    function updateAvatar(avatar, user) {
        if (!avatar || !user) return;
        const image = avatar.querySelector("img");
        const initials = avatar.querySelector("span");
        const photo = getProfilePhoto(user);
        if (image) {
            image.src = photo;
            image.hidden = !photo;
        }
        if (initials) {
            initials.textContent = getUserInitials(user);
            initials.hidden = Boolean(photo);
        }
    }

    function createOptimizedProfilePhoto(file) {
        return new Promise((resolve, reject) => {
            const imageUrl = URL.createObjectURL(file);
            const image = new Image();
            image.onload = function () {
                URL.revokeObjectURL(imageUrl);
                if (!image.naturalWidth || !image.naturalHeight) {
                    reject(new Error("This image has invalid dimensions."));
                    return;
                }
                const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                const context = canvas.getContext("2d");
                if (!context) {
                    reject(new Error("Your browser could not process this image."));
                    return;
                }
                try {
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL("image/jpeg", 0.82));
                } catch (error) {
                    reject(error);
                }
            };
            image.onerror = function () {
                URL.revokeObjectURL(imageUrl);
                reject(new Error("This image could not be opened."));
            };
            image.src = imageUrl;
        });
    }

    async function refreshProfilePhoto(user) {
        if (!supabaseClient || !user?.id) return;
        const path = `${user.id}/profile.jpg`;
        const storage = supabaseClient.storage.from("profile-photos");
        const { data: files, error: listError } = await storage.list(user.id, {
            limit: 100,
            search: "profile.jpg"
        });
        if (listError) throw listError;
        if (!(files || []).some(file => file.name === "profile.jpg")) {
            profilePhotoUrls.set(user.id, "");
            return;
        }
        const { data, error } = await storage.createSignedUrl(path, 3600);
        if (error) throw error;
        profilePhotoUrls.set(user.id, data.signedUrl);
    }

    async function saveProfilePhoto(photo) {
        if (!supabaseClient || !currentUser?.id) {
            showToast("Sign in before changing your profile picture.", "error");
            return false;
        }
        beginSync("Saving profile picture...");
        try {
            const storage = supabaseClient.storage.from("profile-photos");
            const path = `${currentUser.id}/profile.jpg`;
            if (photo) {
                const imageResponse = await fetch(photo);
                if (!imageResponse.ok) throw new Error("The selected image could not be prepared for upload.");
                const imageBlob = await imageResponse.blob();
                const { error } = await storage.upload(path, imageBlob, {
                    contentType: "image/jpeg",
                    upsert: true
                });
                if (error) throw error;
                await refreshProfilePhoto(currentUser);
            } else {
                const { error } = await storage.remove([path]);
                if (error) throw error;
                profilePhotoUrls.set(currentUser.id, "");
            }
            updateProfileMenu(currentUser);
            updateAvatar(document.getElementById("profile-photo-avatar"), currentUser);
            return true;
        } catch (error) {
            console.error("Unable to save profile picture:", error);
            showToast("Your profile picture could not be saved: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    function updateProfileMenu(user) {
        if (!user) return;
        if (profileMenuName) profileMenuName.textContent = user.name || user.email || "Account";
        if (profileMenuRole) profileMenuRole.textContent = user.role || "User";
        updateAvatar(profileMenuAvatar, user);
        updateAvatar(headerProfileAvatar, user);
    }

    function closeProfileMenu(restoreFocus = false) {
        if (!profileMenu || !profileMenuTrigger) return;
        profileMenu.hidden = true;
        profileMenuTrigger.setAttribute("aria-expanded", "false");
        if (restoreFocus) profileMenuTrigger.focus();
    }

    function setProfileMenuOpen(open) {
        if (!profileMenu || !profileMenuTrigger) return;
        profileMenu.hidden = !open;
        profileMenuTrigger.setAttribute("aria-expanded", String(open));
        if (!open) return;

        updateProfileMenu(currentUser);
        closeMobileSidebar();
        toggleNotificationDropdown(true);
        const firstItem = profileMenu.querySelector("[data-profile-action]");
        if (firstItem) firstItem.focus();
    }

    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener("click", openMobileSidebar);
    }

    if (closeSidebarBtn) {
        closeSidebarBtn.addEventListener("click", closeMobileSidebar);
    }

    if (sidebarBackdrop) {
        sidebarBackdrop.addEventListener("click", closeMobileSidebar);
    }

    if (profileMenuTrigger) {
        profileMenuTrigger.addEventListener("click", function () {
            setProfileMenuOpen(profileMenu.hidden);
        });
    }

    document.addEventListener("click", function (event) {
        const actionButton = event.target.closest("[data-profile-action]");
        if (actionButton) {
            const action = actionButton.getAttribute("data-profile-action");
            closeProfileMenu();
            if (action === "profile") showPage("profile");
            if (action === "settings") showPage("settings");
            if (action === "logout") logout();
            return;
        }

        if (profileMenu && !profileMenu.hidden &&
            !profileMenu.contains(event.target) &&
            !profileMenuTrigger?.contains(event.target)) {
            closeProfileMenu();
        }
    });

    document.addEventListener("keydown", function (event) {
        if (!profileMenu || profileMenu.hidden) return;
        const items = Array.from(profileMenu.querySelectorAll("[data-profile-action]"));
        const currentIndex = items.indexOf(document.activeElement);

        if (event.key === "Escape") {
            event.preventDefault();
            closeProfileMenu(true);
            return;
        }

        let nextIndex = currentIndex;
        if (event.key === "ArrowDown") nextIndex = (currentIndex + 1) % items.length;
        if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
        if (event.key === "Home") nextIndex = 0;
        if (event.key === "End") nextIndex = items.length - 1;
        if (nextIndex !== currentIndex && items[nextIndex]) {
            event.preventDefault();
            items[nextIndex].focus();
        }
    });

    if (profileMenu) {
        profileMenu.addEventListener("focusout", function (event) {
            if (profileMenu.contains(event.relatedTarget) ||
                profileMenuTrigger?.contains(event.relatedTarget)) return;
            closeProfileMenu();
        });
    }

    // --------------------------------------------------
    // TOAST & STORAGE HELPERS
    // --------------------------------------------------

    function showToast(message, type = "info") {
        if (!toastContainer) {
            alert(message);
            return;
        }

        const toast = document.createElement("div");
        toast.className = "toast toast-" + type;
        toast.textContent = message;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transition = "opacity 0.25s ease";
            setTimeout(() => toast.remove(), 250);
        }, 3200);
    }

    function beginSync(message) {
        pendingSyncOperations += 1;
        if (syncStatus) {
            syncStatus.textContent = message || "Saving shared data...";
            syncStatus.hidden = false;
        }
    }

    function endSync() {
        pendingSyncOperations = Math.max(0, pendingSyncOperations - 1);
        if (syncStatus && pendingSyncOperations === 0) {
            syncStatus.hidden = true;
        }
    }

    function setTheme(theme, persist = false) {
        const selectedTheme = theme === "dark" ? "dark" : "light";
        document.documentElement.dataset.theme = selectedTheme;

        if (themeToggleBtn) {
            const nextTheme = selectedTheme === "dark" ? "light" : "dark";
            themeToggleBtn.setAttribute("aria-label", "Switch to " + nextTheme + " mode");
            themeToggleBtn.setAttribute("title", "Switch to " + nextTheme + " mode");
            themeToggleBtn.setAttribute("aria-pressed", String(selectedTheme === "dark"));
        }

        if (persist) {
            try {
                localStorage.setItem(STORAGE_KEYS.theme, selectedTheme);
            } catch (error) {
                console.error("Unable to save theme preference:", error);
                showToast("Your theme preference could not be saved in this browser.", "error");
            }
        }

        if (dashboardChartInstance) renderDashboardChart();
    }

    function loadThemePreference() {
        try {
            return localStorage.getItem(STORAGE_KEYS.theme) === "dark" ? "dark" : "light";
        } catch (error) {
            console.error("Unable to load theme preference:", error);
            return "light";
        }
    }

    setTheme(loadThemePreference());
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener("click", function () {
            const nextTheme =
                document.documentElement.dataset.theme === "dark" ? "light" : "dark";
            setTheme(nextTheme, true);
        });
    }

    function isAdmin(user = currentUser) {
        return String(user?.role || "") === "Admin" &&
            String(user?.email || "").toLowerCase() === ADMIN_EMAIL;
    }

    function updateNavigationVisibility() {
        navLinks.forEach(link => {
            const pageName = (link.getAttribute("href") || "").replace("#", "");
            link.hidden = !isAdmin() && ADMIN_ONLY_PAGES.has(pageName);
        });
        document.querySelectorAll(".nav-section").forEach(section => {
            section.hidden = !Array.from(section.querySelectorAll(".nav-link"))
                .some(link => !link.hidden);
        });
    }

    function loadSavedData(key, defaults) {
        try {
            const saved = localStorage.getItem(key);
            if (saved === null) return defaults;
            const parsed = JSON.parse(saved);
            return Array.isArray(parsed) ? parsed : defaults;
        } catch (error) {
            console.error("Unable to load saved data:", error);
            return defaults;
        }
    }

    function loadObjectData(key, defaults) {
        try {
            const saved = localStorage.getItem(key);
            if (saved === null) return defaults;
            const parsed = JSON.parse(saved);
            return (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? parsed : defaults;
        } catch (error) {
            console.error("Unable to load saved object data:", error);
            return defaults;
        }
    }

    function saveData(key, value) {
        if (key === STORAGE_KEYS.systemSettings) {
            return saveSystemSettings(value);
        }
        if (key === STORAGE_KEYS.notificationSettings) {
            return saveNotificationSettings(value);
        }
        if (key === STORAGE_KEYS.users || key === STORAGE_KEYS.currentUser) {
            showToast("Account records can only be updated through the profile or user-management forms.", "error");
            return Promise.resolve(false);
        }
        const collection = Object.keys(STORAGE_KEYS).find(name => STORAGE_KEYS[name] === key);
        if (!collection || !Array.isArray(value)) {
            showToast("This data cannot be saved to the TextileLearn database.", "error");
            return Promise.resolve(false);
        }
        return saveDataBatch([[collection, value]]);
    }

    function stableSerialize(value) {
        if (Array.isArray(value)) {
            return "[" + value.map(stableSerialize).join(",") + "]";
        }
        if (value && typeof value === "object") {
            return "{" + Object.keys(value).sort().map(key =>
                JSON.stringify(key) + ":" + stableSerialize(value[key])
            ).join(",") + "}";
        }
        return JSON.stringify(value);
    }

    function getRecordPayload(record, collection) {
        const payload = { ...record };
        delete payload._cloudId;
        delete payload._ownerId;
        delete payload._createdBy;
        if (collection === "announcements") delete payload.readBy;
        return payload;
    }

    function createRecordId(record) {
        if (record._cloudId) return String(record._cloudId);
        if (record.id !== undefined && record.id !== null && String(record.id)) {
            record._cloudId = String(record.id);
        } else if (window.crypto?.randomUUID) {
            record._cloudId = window.crypto.randomUUID();
        } else {
            record._cloudId = "record-" + Date.now().toString(36) +
                Math.random().toString(36).slice(2);
        }
        return record._cloudId;
    }

    function getRecordOwnerId(record, collection, existingRow) {
        if (existingRow?.owner_id) return existingRow.owner_id;
        if (record._ownerId) return record._ownerId;
        const privateCollections = new Set([
            "participants", "registrations", "attendance", "assessments", "completions"
        ]);
        if (!privateCollections.has(collection)) return null;
        const email = String(record.email || "").trim().toLowerCase();
        if (!isAdmin()) return currentUser?.id || null;
        const owner = users.find(user =>
            String(user.email || "").trim().toLowerCase() === email
        );
        return owner?.id || null;
    }

    async function saveDataBatch(entries) {
        if (!supabaseClient || !currentUser?.id || !Array.isArray(entries)) {
            showToast("You must be signed in to save shared data.", "error");
            return false;
        }
        if (sharedRecordSavePending) {
            showToast("Another shared-data save is still in progress. Please try again.", "warning");
            return false;
        }

        const updatedCollections = new Map();
        for (const [collectionName, value] of entries) {
            const collection = STORAGE_KEYS[collectionName] ? collectionName :
                Object.keys(STORAGE_KEYS).find(name => STORAGE_KEYS[name] === collectionName);
            if (!collection || !Array.isArray(value) ||
                !recordRowsByCollection.has(collection)) {
                showToast("The database collection is not available for this change.", "error");
                return false;
            }
            updatedCollections.set(collection, value);
        }

        const rowsToWrite = [];
        sharedRecordSavePending = true;
        beginSync("Saving shared data...");
        try {
            updatedCollections.forEach((records, collection) => {
                const knownRows = recordRowsByCollection.get(collection);
                const currentIds = new Set();
                records.forEach(record => {
                    if (!record || typeof record !== "object") {
                        throw new Error("A record in " + collection + " is invalid.");
                    }
                    const recordId = createRecordId(record);
                    currentIds.add(recordId);
                    const existingRow = knownRows.get(recordId);
                    const payload = getRecordPayload(record, collection);
                    const ownerId = getRecordOwnerId(record, collection, existingRow);
                    const createdBy = existingRow?.created_by || record._createdBy || currentUser.id;
                    const row = {
                        collection,
                        record_id: recordId,
                        payload,
                        owner_id: ownerId,
                        created_by: createdBy
                    };
                    if (!existingRow ||
                        stableSerialize(existingRow.payload) !== stableSerialize(payload) ||
                        existingRow.owner_id !== ownerId) {
                        rowsToWrite.push(row);
                    }
                });

                if (isAdmin()) {
                    knownRows.forEach((existingRow, recordId) => {
                        if (existingRow.payload?.__deleted || currentIds.has(recordId)) return;
                        rowsToWrite.push({
                            collection,
                            record_id: recordId,
                            payload: { ...existingRow.payload, __deleted: true },
                            owner_id: existingRow.owner_id,
                            created_by: existingRow.created_by
                        });
                    });
                }
            });

            if (rowsToWrite.length) {
                const { data, error } = await supabaseClient
                    .from("app_records")
                    .upsert(rowsToWrite, { onConflict: "collection,record_id" })
                    .select("collection,record_id,payload,owner_id,created_by,created_at,updated_at");
                if (error) throw error;
                (data || []).forEach(row => {
                    const knownRows = recordRowsByCollection.get(row.collection);
                    knownRows.set(row.record_id, row);
                });
                renderActivityPanels();
            }
            return true;
        } catch (error) {
            console.error("Unable to save shared data:", error);
            showToast("Your changes could not be saved to Supabase: " + error.message, "error");
            return false;
        } finally {
            sharedRecordSavePending = false;
            endSync();
        }
    }

    function replaceArrayContents(target, source) {
        target.splice(0, target.length, ...source);
    }

    async function fetchAllRows(table, columns, orderColumns) {
        const allRows = [];
        const pageSize = 1000;
        for (let offset = 0; ; offset += pageSize) {
            let request = supabaseClient.from(table).select(columns);
            orderColumns.forEach(column => {
                request = request.order(column);
            });
            const { data, error } = await request.range(offset, offset + pageSize - 1);
            if (error) throw error;
            allRows.push(...(data || []));
            if (!data || data.length < pageSize) break;
        }
        return allRows;
    }

    function profileFromRow(profile) {
        return {
            id: profile.id,
            name: profile.full_name || "",
            email: profile.email,
            contact: profile.contact || "",
            role: profile.role,
            status: profile.status
        };
    }

    async function loadSupabaseWorkspace(session) {
        if (!supabaseClient || !session?.user?.id) {
            throw new Error("A valid Supabase session is required.");
        }
        const { data: profile, error: profileError } = await supabaseClient
            .from("profiles")
            .select("id,email,full_name,contact,role,status")
            .eq("id", session.user.id)
            .maybeSingle();
        if (profileError) throw profileError;
        if (!profile || profile.status !== "Active") {
            throw new Error("This account is inactive or its TextileLearn profile is unavailable.");
        }
        const normalizedEmail = String(profile.email || "").toLowerCase();
        if ((normalizedEmail === ADMIN_EMAIL && profile.role !== "Admin") ||
            (normalizedEmail !== ADMIN_EMAIL && profile.role !== "User")) {
            throw new Error("This account does not match the permitted TextileLearn role.");
        }

        const [profileRows, appRows, settingRows, preferenceResult, readRows, notificationRows] = await Promise.all([
            fetchAllRows("profiles", "id,email,full_name,contact,role,status,created_at", ["email", "id"]),
            fetchAllRows("app_records", "collection,record_id,payload,owner_id,created_by,created_at,updated_at", ["collection", "record_id"]),
            fetchAllRows("system_settings", "setting_key,setting_value", ["setting_key"]),
            supabaseClient.from("user_preferences")
                .select("notification_settings")
                .eq("user_id", session.user.id)
                .maybeSingle(),
            supabaseClient.from("announcement_reads")
                .select("announcement_id")
                .eq("user_id", session.user.id),
            fetchUserNotifications(session.user.id)
        ]);
        if (preferenceResult.error) throw preferenceResult.error;
        if (readRows.error) throw readRows.error;

        const readIds = new Set((readRows.data || []).map(row => String(row.announcement_id)));
        const collections = {
            programs: [], participants: [], registrations: [], attendance: [],
            schedules: [], announcements: [], agencies: [], governance: [],
            assessments: [], completions: []
        };
        Object.keys(collections).forEach(collection => {
            recordRowsByCollection.set(collection, new Map());
        });

        (appRows || []).forEach(row => {
            const collectionRows = recordRowsByCollection.get(row.collection);
            if (!collectionRows) return;
            const normalizedRow = {
                collection: row.collection,
                record_id: row.record_id,
                payload: row.payload || {},
                owner_id: row.owner_id,
                created_by: row.created_by,
                created_at: row.created_at,
                updated_at: row.updated_at
            };
            collectionRows.set(row.record_id, normalizedRow);
            if (normalizedRow.payload.__deleted === true) return;
            const record = {
                ...normalizedRow.payload,
                _cloudId: row.record_id,
                _ownerId: row.owner_id,
                _createdBy: row.created_by
            };
            if (row.collection === "announcements") {
                if (!record.id) record.id = row.record_id;
                record.readBy = readIds.has(String(record.id || row.record_id))
                    ? [normalizedEmail]
                    : [];
                if (!record.date) record.date = "Recent";
            }
            collections[row.collection].push(record);
        });

        const profiles = (profileRows || []).map(profileFromRow);
        profileActivityRows.clear();
        (profileRows || []).forEach(profile => profileActivityRows.set(profile.id, profile));
        const settingsByKey = new Map((settingRows || []).map(row => [row.setting_key, row.setting_value]));
        currentSession = session;
        currentUser = profileFromRow(profile);
        notifications = notificationRows || [];
        sortNotifications();
        replaceArrayContents(programs, collections.programs);
        replaceArrayContents(participants, collections.participants);
        replaceArrayContents(registrations, collections.registrations);
        replaceArrayContents(attendanceRecords, collections.attendance);
        replaceArrayContents(schedules, collections.schedules);
        replaceArrayContents(announcements, collections.announcements);
        replaceArrayContents(agencies, collections.agencies);
        replaceArrayContents(governanceRecords, collections.governance);
        replaceArrayContents(assessments, collections.assessments);
        replaceArrayContents(completionRecords, collections.completions);
        replaceArrayContents(users, profiles);
        systemSettingsCache = settingsByKey.get("branding") || { ...DEFAULT_SYSTEM_SETTINGS };
        globalNotificationSettings = {
            ...DEFAULT_GLOBAL_NOTIFICATION_SETTINGS,
            ...(settingsByKey.get("notifications") || {})
        };
        const savedPersonalNotificationSettings =
            preferenceResult.data?.notification_settings || {};
        personalNotificationSettings = {
            system: savedPersonalNotificationSettings.system !== false,
            sound: savedPersonalNotificationSettings.sound !== false
        };
        try {
            await refreshProfilePhoto(currentUser);
        } catch (error) {
            console.error("Unable to load profile picture:", error);
            showToast("Your profile picture could not be loaded: " + error.message, "error");
        }
        updateNavigationVisibility();
        updateProfileMenu(currentUser);
        if (headerUser) headerUser.textContent = currentUser.name + " (" + currentUser.role + ")";
        applyBranding();
        startNotificationRealtime(currentUser.id);
        renderNotificationBell();
    }

    async function saveSystemSettings(value) {
        if (!supabaseClient || !currentUser?.id || !isAdmin()) {
            showToast("Only the designated Admin can update system settings.", "error");
            return false;
        }
        beginSync("Saving system settings...");
        try {
            const { error } = await supabaseClient.from("system_settings").upsert({
                setting_key: "branding",
                setting_value: value,
                updated_by: currentUser.id
            }, { onConflict: "setting_key" });
            if (error) throw error;
            systemSettingsCache = { ...value };
            return true;
        } catch (error) {
            console.error("Unable to save system settings:", error);
            showToast("System settings could not be saved to Supabase: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    async function saveNotificationSettings(value) {
        if (!supabaseClient || !currentUser?.id) {
            showToast("You must be signed in to save notification settings.", "error");
            return false;
        }
        beginSync("Saving notification preferences...");
        try {
            const globalChanged = isAdmin() &&
                ["email", "sms", "system"].some(key =>
                    Boolean(value[key]) !== Boolean(globalNotificationSettings[key])
                );
            const personalChanged =
                Boolean(value.sound) !== Boolean(personalNotificationSettings.sound);
            if (globalChanged) {
                const { error } = await supabaseClient.from("system_settings").upsert({
                    setting_key: "notifications",
                    setting_value: {
                        email: Boolean(value.email),
                        sms: Boolean(value.sms),
                        system: Boolean(value.system)
                    },
                    updated_by: currentUser.id
                }, { onConflict: "setting_key" });
                if (error) throw error;
                globalNotificationSettings = {
                    email: Boolean(value.email),
                    sms: Boolean(value.sms),
                    system: Boolean(value.system)
                };
            }
            if (personalChanged) {
                const preferences = {
                    ...personalNotificationSettings,
                    sound: Boolean(value.sound)
                };
                const { error: preferenceError } = await supabaseClient.from("user_preferences").upsert({
                    user_id: currentUser.id,
                    notification_settings: preferences
                }, { onConflict: "user_id" });
                if (preferenceError) throw preferenceError;
                personalNotificationSettings = preferences;
            }
            return true;
        } catch (error) {
            console.error("Unable to save notification settings:", error);
            showToast("Notification settings could not be saved to Supabase: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    async function updateProfileRecord(profileId, values) {
        if (!supabaseClient || !currentUser?.id || !profileId) return false;
        beginSync("Saving profile...");
        try {
            const { data, error } = await supabaseClient.from("profiles")
                .update({ full_name: values.name, contact: values.contact || null })
                .eq("id", profileId)
                .select("id,email,full_name,contact,role,status")
                .single();
            if (error) throw error;
            const updated = profileFromRow(data);
            const index = users.findIndex(user => user.id === updated.id);
            if (index >= 0) users[index] = updated;
            if (currentUser.id === updated.id) {
                currentUser = updated;
                updateProfileMenu(currentUser);
                if (headerUser) headerUser.textContent = currentUser.name + " (" + currentUser.role + ")";
            }
            return true;
        } catch (error) {
            console.error("Unable to update account profile:", error);
            showToast("Profile details could not be saved to Supabase: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    async function updateProfileStatus(profile, status) {
        if (!supabaseClient || !currentUser?.id || !isAdmin() || !profile?.id) {
            showToast("Only the designated Admin can update account status.", "error");
            return false;
        }
        beginSync("Updating account status...");
        try {
            const { data, error } = await supabaseClient.from("profiles")
                .update({ status })
                .eq("id", profile.id)
                .select("id,email,full_name,contact,role,status")
                .single();
            if (error) throw error;
            const index = users.findIndex(user => user.id === profile.id);
            if (index >= 0) users[index] = profileFromRow(data);
            return true;
        } catch (error) {
            console.error("Unable to update account status:", error);
            showToast("Account status could not be saved to Supabase: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    const DEFAULT_SYSTEM_SETTINGS = {
        systemName: "TextileLearn",
        systemType: "Training and Skills Management System",
        project: "Enterprise Training Initiative",
        version: "1.0"
    };
    const DEFAULT_GLOBAL_NOTIFICATION_SETTINGS = { email: true, sms: false, system: true };
    let systemSettingsCache = { ...DEFAULT_SYSTEM_SETTINGS };

    function loadSystemSettings() {
        return { ...systemSettingsCache };
    }

    function loadNotificationSettings() {
        return {
            ...DEFAULT_GLOBAL_NOTIFICATION_SETTINGS,
            ...globalNotificationSettings,
            sound: personalNotificationSettings.sound !== false
        };
    }

    function applyBranding() {
        const settings = loadSystemSettings();
        const sidebarName = document.getElementById("sidebar-system-name");
        const sidebarVersion = document.getElementById("sidebar-system-version");
        const footerText = document.getElementById("main-footer-text");

        if (sidebarName) sidebarName.textContent = settings.systemName + " System";
        if (sidebarVersion) sidebarVersion.textContent = "Version " + settings.version;
        if (footerText) {
            footerText.innerHTML = `&copy; 2026 ${escapeHTML(settings.systemName)}. ${escapeHTML(settings.systemType)}.`;
        }
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (character) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[character];
        });
    }

    function showFormDialog({
        title,
        description = "",
        fields = [],
        submitLabel = "Save",
        danger = false
    }) {
        return new Promise(resolve => {
            if (!appDialog || !appDialogForm || !appDialogFields) {
                showToast("This browser does not support the required dialog.", "error");
                resolve(null);
                return;
            }

            if (activeDialogResolve) {
                activeDialogResolve(null);
                activeDialogResolve = null;
            }

            appDialogTitle.textContent = title;
            appDialogDescription.textContent = description;
            appDialogDescription.hidden = !description;
            appDialogFields.replaceChildren();
            appDialogSubmit.textContent = submitLabel;
            appDialogSubmit.classList.toggle("btn-danger", danger);

            fields.forEach((field, index) => {
                const group = document.createElement("div");
                group.className = "form-group";

                const label = document.createElement("label");
                const fieldId = "app-dialog-field-" + index;
                label.htmlFor = fieldId;
                label.textContent = field.label;

                let control;
                if (field.type === "textarea") {
                    control = document.createElement("textarea");
                    control.rows = field.rows || 4;
                } else if (field.type === "select") {
                    control = document.createElement("select");
                    (field.options || []).forEach(optionData => {
                        const option = document.createElement("option");
                        option.value = optionData.value;
                        option.textContent = optionData.label;
                        control.appendChild(option);
                    });
                } else {
                    control = document.createElement("input");
                    control.type = field.type || "text";
                }

                control.id = fieldId;
                control.name = field.name;
                control.value = field.value ?? "";
                control.required = Boolean(field.required);
                if (field.placeholder) control.placeholder = field.placeholder;
                if (field.min !== undefined) control.min = field.min;
                if (field.max !== undefined) control.max = field.max;
                if (field.step !== undefined) control.step = field.step;

                group.append(label, control);
                appDialogFields.appendChild(group);
            });

            activeDialogResolve = resolve;
            appDialog.showModal();
            const firstControl = appDialogFields.querySelector("input, select, textarea");
            if (firstControl) firstControl.focus();
        });
    }

    async function showUserProfileDialog(user) {
        if (!isAdmin()) {
            showToast("Unauthorized: Only administrators can view other user profiles.", "error");
            return;
        }
        if (!appDialog || !appDialogForm || !appDialogFields) {
            showToast("This browser does not support the required dialog.", "error");
            return;
        }

        if (user.id && !profilePhotoUrls.has(user.id)) {
            try {
                await refreshProfilePhoto(user);
            } catch (error) {
                console.error("Unable to load user profile picture:", error);
                showToast("User profile picture could not be loaded: " + error.message, "error");
            }
        }
        const photo = getProfilePhoto(user);
        const avatar = photo
            ? `<img src="${escapeHTML(photo)}" alt="">`
            : `<span>${escapeHTML(getUserInitials(user))}</span>`;
        const accountStatus = user.status || "Active";
        appDialogTitle.textContent = "User Profile";
        appDialogDescription.textContent = "Account information";
        appDialogDescription.hidden = false;
        appDialogFields.innerHTML = `
            <div class="user-profile-summary">
                <div class="user-profile-avatar" aria-hidden="true">${avatar}</div>
                <strong>${escapeHTML(user.name || "Account")}</strong>
            </div>
            <dl class="user-profile-details">
                <div><dt>Email Address</dt><dd>${escapeHTML(user.email || "Not provided")}</dd></div>
                <div><dt>Contact Number</dt><dd>${escapeHTML(getUserContact(user) || "Not provided")}</dd></div>
                <div><dt>Account Role</dt><dd>${escapeHTML(user.role || "User")}</dd></div>
                <div><dt>Status</dt><dd>${escapeHTML(accountStatus)}</dd></div>
            </dl>
        `;
        appDialogSubmit.textContent = "Close";
        appDialogSubmit.classList.remove("btn-danger");
        if (activeDialogResolve) {
            activeDialogResolve(null);
            activeDialogResolve = null;
        }
        appDialog.showModal();
    }

    function confirmAction(message, title = "Please confirm") {
        return showFormDialog({
            title,
            description: message,
            submitLabel: "Confirm",
            danger: true
        }).then(result => result !== null);
    }

    if (appDialogForm) {
        appDialogForm.addEventListener("submit", function (event) {
            event.preventDefault();
            if (!appDialogForm.reportValidity()) return;

            const values = {};
            new FormData(appDialogForm).forEach((value, key) => {
                values[key] = value;
            });

            const resolve = activeDialogResolve;
            activeDialogResolve = null;
            appDialog.close("submit");
            if (resolve) resolve(values);
        });
    }

    if (appDialog) {
        appDialog.addEventListener("close", function () {
            if (!activeDialogResolve) return;
            const resolve = activeDialogResolve;
            activeDialogResolve = null;
            resolve(null);
        });

        appDialog.querySelectorAll("[data-dialog-cancel]").forEach(button => {
            button.addEventListener("click", function () {
                appDialog.close("cancel");
            });
        });
    }

    function statusClass(status) {
        return String(status || "").toLowerCase().replace(/\s+/g, "-");
    }

    function isValidEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
    }

    function isValidContactNumber(contact) {
        return !contact || /^[+0-9().\-\s]{5,24}$/.test(contact);
    }

    function isValidDateString(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));
        return date.getUTCFullYear() === year &&
            date.getUTCMonth() === month - 1 &&
            date.getUTCDate() === day;
    }

    function createQrToken() {
        const values = new Uint8Array(16);
        if (window.crypto?.getRandomValues) {
            window.crypto.getRandomValues(values);
            return Array.from(values, value => value.toString(16).padStart(2, "0")).join("");
        }
        return Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

    // --------------------------------------------------
    // LOAD SYSTEM DATA
    // --------------------------------------------------

    let programs = [];
    let participants = [];
    let registrations = [];
    let schedules = [];
    let attendanceRecords = [];
    let announcements = [];
    let agencies = [];
    let governanceRecords = [];
    let assessments = [];
    let completionRecords = [];
    let users = [];
    let notifications = [];

    function getUserContact(user) {
        const accountContact = String(user?.contact || "").trim();
        if (accountContact) return accountContact;

        const email = String(user?.email || "").trim().toLowerCase();
        if (!email) return "";
        for (let index = registrations.length - 1; index >= 0; index -= 1) {
            const registration = registrations[index];
            if ((registration.email || "").toLowerCase() !== email) continue;
            const contact = String(registration.contact || "").trim();
            if (contact) return contact;
        }
        return "";
    }

    // --------------------------------------------------
    // NOTIFICATION BELL SYSTEM
    // --------------------------------------------------

    function isAnnouncementRead(item) {
        const email = (currentUser?.email || "").toLowerCase();
        if (!email) return true;
        return Array.isArray(item.readBy) && item.readBy.includes(email);
    }

    async function markAnnouncementNotificationsAsRead(items) {
        const entityIds = items
            .map(item => String(item.id || item._cloudId || ""))
            .filter(Boolean);
        if (!entityIds.length || !currentUser?.id) return;

        const readAt = new Date().toISOString();
        const { error } = await supabaseClient.from("notifications")
            .update({ read_at: readAt })
            .eq("recipient_id", currentUser.id)
            .eq("type", "announcement_published")
            .in("entity_id", entityIds)
            .is("read_at", null);
        if (error) throw error;

        const idSet = new Set(entityIds);
        notifications.forEach(notification => {
            if (notification.type === "announcement_published" &&
                idSet.has(String(notification.entity_id)) &&
                !notification.read_at) {
                notification.read_at = readAt;
            }
        });
        renderNotificationBell();
    }

    async function markAnnouncementAsRead(index) {
        const email = (currentUser?.email || "").toLowerCase();
        const item = announcements[index];
        if (!email || !currentUser?.id || !item) return false;
        if (isAnnouncementRead(item)) return true;
        beginSync("Updating notification status...");
        try {
            const { error } = await supabaseClient.from("announcement_reads").upsert({
                user_id: currentUser.id,
                announcement_id: String(item.id)
            }, { onConflict: "user_id,announcement_id" });
            if (error) throw error;
            await markAnnouncementNotificationsAsRead([item]);
            if (!Array.isArray(item.readBy)) item.readBy = [];
            item.readBy.push(email);
            renderNotificationBell();
            return true;
        } catch (error) {
            console.error("Unable to mark announcement as read:", error);
            showToast("Notification status could not be saved: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    async function markAllAnnouncementsAsRead() {
        const email = (currentUser?.email || "").toLowerCase();
        if (!email || !currentUser?.id) return;
        const unread = announcements.filter(item => !isAnnouncementRead(item));
        if (unread.length) {
            beginSync("Updating notification status...");
            try {
                const { error } = await supabaseClient.from("announcement_reads").upsert(
                    unread.map(item => ({
                        user_id: currentUser.id,
                        announcement_id: String(item.id)
                    })),
                    { onConflict: "user_id,announcement_id" }
                );
                if (error) throw error;
                await markAnnouncementNotificationsAsRead(unread);
            } catch (error) {
                console.error("Unable to mark announcements as read:", error);
                showToast("Notification status could not be saved: " + error.message, "error");
                return;
            } finally {
                endSync();
            }
            unread.forEach(item => {
                if (!Array.isArray(item.readBy)) item.readBy = [];
                item.readBy.push(email);
            });
            renderNotificationBell();
            if (document.getElementById("announcement-list")) {
                showPage("announcements");
            }
            showToast("All notifications marked as read.", "success");
        }
    }

    function renderNotificationBell() {
        if (!notificationBadge || !notificationDropdownList) return;

        const unreadCount = notifications.filter(item => !item.read_at).length;

        if (notificationBellBtn) {
            notificationBellBtn.classList.toggle("has-unread", unreadCount > 0);
            notificationBellBtn.setAttribute(
                "aria-label",
                unreadCount > 0
                    ? `Notifications, ${unreadCount} unread ${unreadCount === 1 ? "notification" : "notifications"}`
                    : "Notifications"
            );
        }

        if (unreadCount > 0) {
            notificationBadge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
            notificationBadge.hidden = false;
        } else {
            notificationBadge.hidden = true;
        }

        if (!notifications.length) {
            notificationDropdownList.innerHTML = `
                <div class="notif-empty-state">No notifications or announcements yet.</div>
            `;
            return;
        }

        const recentItems = [...notifications]
            .sort((left, right) => new Date(right.created_at) - new Date(left.created_at))
            .slice(0, 6);

        notificationDropdownList.innerHTML = recentItems.map(item => {
            const unread = !item.read_at;
            return `
                <div class="notif-dropdown-item ${unread ? "unread" : ""}" data-notification-id="${escapeHTML(item.id)}"
                    role="button" tabindex="0" aria-label="${escapeHTML(item.title)}">
                    <div class="notif-item-body">
                        <div class="notif-item-title">${escapeHTML(item.title)}</div>
                        <div class="notif-item-msg">${escapeHTML(item.message)}</div>
                        <div class="notif-item-meta">${escapeHTML(formatNotificationDate(item.created_at))}</div>
                    </div>
                    ${unread ? '<span class="notif-unread-dot" title="Unread"></span>' : ""}
                </div>
            `;
        }).join("");
    }

    function formatNotificationDate(value) {
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? "Recently"
            : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    }

    function getNotificationTarget(item) {
        const targets = {
            registration_submitted: { page: "registration", label: "registrations" },
            registration_approved: { page: "registration", label: "your registration" },
            registration_rejected: { page: "registration", label: "your registration" },
            schedule_created: { page: "schedules", label: "training schedules" },
            schedule_updated: { page: "schedules", label: "training schedules" },
            announcement_published: { page: "announcements", label: "announcements" },
            attendance_recorded: { page: "attendance", label: "attendance" },
            assessment_available: { page: "assessment", label: "assessments" },
            completion_available: { page: "records", label: "training records" },
            user_registered: { page: "users", label: "user accounts" }
        };
        return targets[item.type] || { page: "announcements", label: "announcements" };
    }

    function sortNotifications() {
        notifications.sort((left, right) =>
            new Date(right.created_at) - new Date(left.created_at)
        );
    }

    function mergeNotifications(rows) {
        const byId = new Map(notifications.map(item => [item.id, item]));
        (rows || []).forEach(row => byId.set(row.id, row));
        notifications = Array.from(byId.values());
        sortNotifications();
        renderNotificationBell();
    }

    async function fetchUserNotifications(userId) {
        const allRows = [];
        const pageSize = 1000;
        for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await supabaseClient
                .from("notifications")
                .select("id,recipient_id,type,title,message,link,entity_id,created_at,read_at")
                .eq("recipient_id", userId)
                .order("created_at", { ascending: false })
                .order("id", { ascending: false })
                .range(offset, offset + pageSize - 1);
            if (error) throw error;
            allRows.push(...(data || []));
            if (!data || data.length < pageSize) break;
        }
        return allRows;
    }

    async function refreshNotificationsFromSupabase(userId) {
        if (!supabaseClient || currentUser?.id !== userId) return;
        try {
            const rows = await fetchUserNotifications(userId);
            if (currentUser?.id === userId) mergeNotifications(rows);
        } catch (error) {
            console.error("Unable to refresh notifications:", error);
        }
    }

    function stopNotificationRealtime() {
        const channel = notificationRealtimeChannel;
        notificationRealtimeChannel = null;
        notificationRealtimeUserId = null;
        if (!channel || !supabaseClient) return;
        supabaseClient.removeChannel(channel).then(status => {
            if (status !== "ok") {
                console.error("Unable to cleanly close notification subscription:", status);
            }
        }).catch(error => {
            console.error("Unable to close notification subscription:", error);
        });
    }

    function startNotificationRealtime(userId) {
        if (!supabaseClient || !userId || notificationRealtimeUserId === userId) return;
        stopNotificationRealtime();
        notificationRealtimeUserId = userId;
        notificationRealtimeChannel = supabaseClient
            .channel("textilelearn-notifications-" + userId)
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "notifications",
                filter: "recipient_id=eq." + userId
            }, payload => {
                if (currentUser?.id !== userId) return;
                if (payload.eventType === "INSERT" && payload.new) {
                    if (!notifications.some(item => item.id === payload.new.id)) {
                        mergeNotifications([payload.new]);
                        if (!payload.new.read_at) playNotificationSound();
                    }
                    return;
                }
                if (payload.eventType === "UPDATE" && payload.new) {
                    mergeNotifications([payload.new]);
                }
            })
            .subscribe(status => {
                if (status === "SUBSCRIBED") {
                    refreshNotificationsFromSupabase(userId);
                } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    console.error("Notification Realtime subscription status:", status);
                }
            });
    }

    function stopActivityRealtime() {
        const channel = activityRealtimeChannel;
        activityRealtimeChannel = null;
        activityRealtimeUserId = null;
        if (!channel || !supabaseClient) return;
        supabaseClient.removeChannel(channel).then(status => {
            if (status !== "ok") {
                console.error("Unable to cleanly close activity subscription:", status);
            }
        }).catch(error => {
            console.error("Unable to close activity subscription:", error);
        });
    }

    function applyActivityRecordChange(payload, userId) {
        if (currentUser?.id !== userId || !["dashboard", "recent-activities"].includes(activePageName)) return;
        const row = payload.eventType === "DELETE" ? payload.old : payload.new;
        if (!row?.collection || !row.record_id) return;
        const collectionRows = recordRowsByCollection.get(row.collection);
        if (!collectionRows) return;

        if (payload.eventType === "DELETE") {
            collectionRows.delete(row.record_id);
        } else {
            collectionRows.set(row.record_id, {
                collection: row.collection,
                record_id: row.record_id,
                payload: row.payload || {},
                owner_id: row.owner_id,
                created_by: row.created_by,
                created_at: row.created_at,
                updated_at: row.updated_at
            });
        }
        renderActivityPanels();
    }

    function applyActivityProfileChange(payload, userId) {
        if (currentUser?.id !== userId || !["dashboard", "recent-activities"].includes(activePageName)) return;
        const profile = payload.eventType === "DELETE" ? payload.old : payload.new;
        if (!profile?.id) return;
        if (payload.eventType === "DELETE") {
            profileActivityRows.delete(profile.id);
        } else {
            profileActivityRows.set(profile.id, profile);
        }
        renderActivityPanels();
    }

    function startActivityRealtime(userId) {
        if (!supabaseClient || !userId || activityRealtimeUserId === userId) return;
        stopActivityRealtime();
        activityRealtimeUserId = userId;
        activityRealtimeChannel = supabaseClient
            .channel("textilelearn-activities-" + userId)
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "app_records"
            }, payload => applyActivityRecordChange(payload, userId))
            .on("postgres_changes", {
                event: "*",
                schema: "public",
                table: "profiles"
            }, payload => applyActivityProfileChange(payload, userId))
            .subscribe(status => {
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    console.error("Activity Realtime subscription status:", status);
                }
            });
    }

    function syncActivityRealtimeSubscription(pageName) {
        if (pageName === "dashboard" || pageName === "recent-activities") {
            startActivityRealtime(currentUser?.id);
        } else {
            stopActivityRealtime();
        }
    }

    async function markNotificationAsRead(notificationId) {
        const item = notifications.find(notification => notification.id === notificationId);
        if (!currentUser?.id || !item || item.read_at) return Boolean(item);
        beginSync("Updating notification status...");
        try {
            const { error } = await supabaseClient.from("notifications")
                .update({ read_at: new Date().toISOString() })
                .eq("id", notificationId)
                .eq("recipient_id", currentUser.id)
                .is("read_at", null);
            if (error) throw error;
            item.read_at = new Date().toISOString();
            if (item.type === "announcement_published") {
                const announcement = announcements.find(candidate =>
                    String(candidate.id || candidate._cloudId) === String(item.entity_id)
                );
                const email = String(currentUser.email || "").toLowerCase();
                if (announcement && email) {
                    if (!Array.isArray(announcement.readBy)) announcement.readBy = [];
                    if (!announcement.readBy.includes(email)) announcement.readBy.push(email);
                }
            }
            renderNotificationBell();
            return true;
        } catch (error) {
            console.error("Unable to mark notification as read:", error);
            showToast("Notification status could not be saved: " + error.message, "error");
            return false;
        } finally {
            endSync();
        }
    }

    async function markAllNotificationsAsRead() {
        if (!currentUser?.id) return;
        const unread = notifications.filter(item => !item.read_at);
        if (!unread.length) return;
        const readAt = new Date().toISOString();
        beginSync("Updating notification status...");
        try {
            const { error } = await supabaseClient.from("notifications")
                .update({ read_at: readAt })
                .eq("recipient_id", currentUser.id)
                .is("read_at", null);
            if (error) throw error;
            unread.forEach(item => { item.read_at = readAt; });
            const readAnnouncementIds = new Set(unread
                .filter(item => item.type === "announcement_published")
                .map(item => String(item.entity_id)));
            const email = String(currentUser.email || "").toLowerCase();
            if (email) {
                announcements.forEach(announcement => {
                    if (readAnnouncementIds.has(String(announcement.id || announcement._cloudId))) {
                        if (!Array.isArray(announcement.readBy)) announcement.readBy = [];
                        if (!announcement.readBy.includes(email)) announcement.readBy.push(email);
                    }
                });
            }
            renderNotificationBell();
            showToast("All notifications marked as read.", "success");
        } catch (error) {
            console.error("Unable to mark notifications as read:", error);
            showToast("Notification status could not be saved: " + error.message, "error");
        } finally {
            endSync();
        }
    }

    function unlockNotificationAudio() {
        if (!loadNotificationSettings().sound || notificationAudioContext) return;
        const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextConstructor) return;

        try {
            notificationAudioContext = new AudioContextConstructor();
            const context = notificationAudioContext;
            if (context.state === "suspended") {
                context.resume().catch(error => {
                    console.error("Unable to resume notification audio:", error);
                });
            }
        } catch (error) {
            console.error("Unable to initialize notification sound:", error);
        }
    }

    document.addEventListener("pointerdown", unlockNotificationAudio, { once: true });
    document.addEventListener("keydown", unlockNotificationAudio, { once: true });

    function playNotificationSound() {
        if (!loadNotificationSettings().sound) return;
        if (!notificationAudioContext) unlockNotificationAudio();
        if (!notificationAudioContext) {
            console.error("Notification sound is unavailable in this browser.");
            return;
        }

        try {
            const context = notificationAudioContext;
            const playTone = function () {
                try {
                    const oscillator = context.createOscillator();
                    const gain = context.createGain();
                    const startTime = context.currentTime;
                    oscillator.type = "sine";
                    oscillator.frequency.setValueAtTime(740, startTime);
                    gain.gain.setValueAtTime(0.0001, startTime);
                    gain.gain.exponentialRampToValueAtTime(0.025, startTime + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);
                    oscillator.connect(gain);
                    gain.connect(context.destination);
                    oscillator.onended = function () {
                        oscillator.disconnect();
                        gain.disconnect();
                    };
                    oscillator.start(startTime);
                    oscillator.stop(startTime + 0.17);
                } catch (error) {
                    console.error("Unable to play notification sound:", error);
                }
            };

            if (context.state === "suspended") {
                context.resume().then(playTone).catch(error => {
                    console.error("Unable to resume notification audio:", error);
                });
            } else {
                playTone();
            }
        } catch (error) {
            console.error("Unable to initialize notification sound:", error);
        }
    }

    function toggleNotificationDropdown(forceClose = false) {
        if (!notificationDropdown || !notificationBellBtn) return;
        const willOpen = forceClose ? false : notificationDropdown.hidden;
        notificationDropdown.hidden = !willOpen;
        notificationBellBtn.setAttribute("aria-expanded", String(willOpen));
    }

    if (notificationBellBtn) {
        notificationBellBtn.addEventListener("click", function (event) {
            event.stopPropagation();
            toggleNotificationDropdown();
        });
    }

    if (markAllReadBtn) {
        markAllReadBtn.addEventListener("click", async function (event) {
            event.stopPropagation();
            await markAllNotificationsAsRead();
        });
    }

    if (viewAllNotificationsLink) {
        viewAllNotificationsLink.addEventListener("click", function (event) {
            event.preventDefault();
            toggleNotificationDropdown(true);
            showPage("announcements");
        });
    }

    if (notificationDropdownList) {
        const openNotification = async function (itemEl) {
            if (!itemEl) return;
            const notificationId = itemEl.getAttribute("data-notification-id");
            const item = notifications.find(notification => notification.id === notificationId);
            if (!item) return;
            if (!await markNotificationAsRead(notificationId)) return;
            toggleNotificationDropdown(true);
            const target = getNotificationTarget(item);
            showPage(target.page);
            if (window.location.hash !== "#" + target.page) {
                window.location.hash = target.page;
            }
        };
        notificationDropdownList.addEventListener("click", async function (event) {
            await openNotification(event.target.closest("[data-notification-id]"));
        });
        notificationDropdownList.addEventListener("keydown", async function (event) {
            if (event.key !== "Enter" && event.key !== " ") return;
            const itemEl = event.target.closest("[data-notification-id]");
            if (!itemEl) return;
            event.preventDefault();
            await openNotification(itemEl);
        });
    }

    document.addEventListener("click", function (event) {
        if (notificationWrapper && !notificationWrapper.contains(event.target)) {
            toggleNotificationDropdown(true);
        }
    });

    // --------------------------------------------------
    // DASHBOARD CHART RENDERER
    // --------------------------------------------------

    function renderDashboardChart() {
        const canvas = document.getElementById("dashboard-program-chart");
        if (!canvas || typeof window.Chart === "undefined") return;

        if (dashboardChartInstance) {
            dashboardChartInstance.destroy();
            dashboardChartInstance = null;
        }

        const userEmail = (currentUser?.email || "").toLowerCase();
        const visibleParticipants = isAdmin()
            ? participants
            : participants.filter(part => (part.email || "").toLowerCase() === userEmail);
        const visibleAttendance = isAdmin()
            ? attendanceRecords
            : attendanceRecords.filter(record =>
                (record.email || "").toLowerCase() === userEmail
            );

        const labels = programs.map(p => p.name);
        const enrolledCounts = programs.map(p =>
            visibleParticipants.filter(part =>
                part.program === p.name && part.status === "Approved"
            ).length
        );
        const attendanceCounts = programs.map(p =>
            visibleAttendance.filter(att => att.program === p.name).length
        );
        const themeColors = getComputedStyle(document.documentElement);

        dashboardChartInstance = new Chart(canvas, {
            type: "bar",
            data: {
                labels: labels.length ? labels : ["No Programs"],
                datasets: [
                    {
                        label: "Approved Trainees",
                        data: labels.length ? enrolledCounts : [0],
                        backgroundColor: themeColors.getPropertyValue("--ocean-blue").trim(),
                        borderRadius: 6,
                        barPercentage: 0.55
                    },
                    {
                        label: "Attendance Recorded",
                        data: labels.length ? attendanceCounts : [0],
                        backgroundColor: themeColors.getPropertyValue("--information").trim(),
                        borderRadius: 6,
                        barPercentage: 0.55
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: {
                            color: themeColors.getPropertyValue("--heading-navy").trim(),
                            font: { size: 12, weight: "600" },
                            usePointStyle: true,
                            padding: 16
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: themeColors.getPropertyValue("--text-muted").trim(),
                            font: { size: 11 }
                        }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: {
                            stepSize: 1,
                            color: themeColors.getPropertyValue("--text-muted").trim(),
                            font: { size: 11 }
                        },
                        grid: { color: themeColors.getPropertyValue("--border-light").trim() }
                    }
                }
            }
        });
    }

    // --------------------------------------------------
    // TABLE & LIST RENDERERS
    // --------------------------------------------------

    function programOptions() {
        return programs.map(p =>
            `<option value="${escapeHTML(p.name)}">${escapeHTML(p.name)}</option>`
        ).join("");
    }

    function programRows() {
        if (!programs.length) {
            return `<tr><td colspan="${isAdmin() ? 4 : 3}">No training programs yet.</td></tr>`;
        }

        return programs.map((program, index) => `
            <tr>
                <td><strong>${escapeHTML(program.name)}</strong></td>
                <td>${escapeHTML(program.description)}</td>
                <td>${escapeHTML(program.duration)}</td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-outline"
                                data-program-action="edit" data-program-index="${index}">Edit</button>
                            <button type="button" class="btn-sm btn-danger"
                                data-program-action="delete" data-program-index="${index}">Delete</button>
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function agencyOptions() {
        return agencies
            .filter(a => a.status === "Active")
            .map(a => `<option value="${escapeHTML(a.name)}">${escapeHTML(a.name)}</option>`)
            .join("");
    }

    function participantRows() {
        const userEmail = (currentUser?.email || "").toLowerCase();
        const visibleParticipants = participants
            .map((participant, index) => ({ participant, index }))
            .filter(({ participant }) =>
                isAdmin() || (participant.email || "").toLowerCase() === userEmail
            );

        if (!visibleParticipants.length) {
            return `<tr><td colspan="${isAdmin() ? 7 : 6}">No participants registered yet.</td></tr>`;
        }

        return visibleParticipants.map(({ participant: p, index }) => `
            <tr>
                <td><strong>${escapeHTML(p.name)}</strong></td>
                <td>${escapeHTML(p.email)}</td>
                <td>${escapeHTML(p.contact)}</td>
                <td>${escapeHTML(p.program)}</td>
                <td>${escapeHTML(p.agency || "--")}</td>
                <td><span class="status ${statusClass(p.status)}">${escapeHTML(p.status)}</span></td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-outline"
                                data-participant-action="edit" data-participant-index="${index}">Edit</button>
                            <button type="button" class="btn-sm btn-danger"
                                data-participant-action="delete" data-participant-index="${index}">Remove</button>
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function registrationRows(statusFilter = "") {
        const indexed = registrations.map((item, idx) => ({ ...item, originalIndex: idx }));
        const visibleRegistrations = (isAdmin()
            ? indexed
            : indexed.filter(p =>
                (p.email || "").toLowerCase() ===
                (currentUser?.email || "").toLowerCase()
            )).filter(p => !statusFilter || p.status === statusFilter);

        if (!visibleRegistrations.length) {
            const emptyMessage = statusFilter === "Pending"
                ? "No pending registration requests."
                : "No registration requests found.";
            return `<tr><td colspan="${isAdmin() ? 6 : 5}">${emptyMessage}</td></tr>`;
        }

        return visibleRegistrations.map(p => `
            <tr>
                <td><strong>${escapeHTML(p.name)}</strong></td>
                <td>${escapeHTML(p.program)}</td>
                <td>${escapeHTML(p.email)}</td>
                <td>${escapeHTML(p.agency)}</td>
                <td><span class="status ${statusClass(p.status)}">${escapeHTML(p.status)}</span></td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            ${p.status === "Pending" ? `
                                <button type="button" class="btn-sm btn-success"
                                    data-reg-action="approve" data-reg-index="${p.originalIndex}">
                                    Approve
                                </button>
                                <button type="button" class="btn-sm btn-danger"
                                    data-reg-action="reject" data-reg-index="${p.originalIndex}">
                                    Reject
                                </button>
                            ` : `<span class="text-muted">${escapeHTML(p.status)}</span>`}
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function scheduleRows() {
        if (!schedules.length) {
            return `<tr><td colspan="${isAdmin() ? 5 : 4}">No schedules available.</td></tr>`;
        }

        return schedules
            .map((schedule, index) => ({ schedule, index }))
            .sort((a, b) => {
                const dateA = `${a.schedule.date || ""}T${a.schedule.time || "00:00"}`;
                const dateB = `${b.schedule.date || ""}T${b.schedule.time || "00:00"}`;
                return dateA.localeCompare(dateB);
            })
            .map(({ schedule: s, index }) => `
            <tr>
                <td><strong>${escapeHTML(s.program)}</strong></td>
                <td>${escapeHTML(s.date)}</td>
                <td>${escapeHTML(s.time)}</td>
                <td>${escapeHTML(s.venue)}</td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-outline"
                                data-schedule-action="edit" data-schedule-index="${index}">Edit</button>
                            <button type="button" class="btn-sm btn-danger"
                                data-schedule-action="delete" data-schedule-index="${index}">Delete</button>
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function attendanceRows() {
        let visibleRecords = attendanceRecords;

        if (!isAdmin()) {
            visibleRecords = attendanceRecords.filter(r =>
                (r.email || "").toLowerCase() ===
                (currentUser?.email || "").toLowerCase()
            );
        }

        if (!visibleRecords.length) {
            return '<tr><td colspan="4">No attendance has been recorded yet.</td></tr>';
        }

        return visibleRecords.slice().reverse().map(r => `
            <tr>
                <td><strong>${escapeHTML(r.name)}</strong></td>
                <td>${escapeHTML(r.program)}</td>
                <td><span class="status approved">${escapeHTML(r.status)}</span></td>
                <td>${escapeHTML(r.dateTime)}</td>
            </tr>
        `).join("");
    }

    function announcementCards() {
        if (!announcements.length) {
            return "<p>No announcements have been posted yet.</p>";
        }

        return announcements
            .map((a, idx) => ({ a, idx }))
            .reverse()
            .map(({ a, idx }) => {
                const unread = !isAnnouncementRead(a);
                return `
                    <div class="announcement-item ${unread ? "unread" : ""}">
                        <div class="announcement-item-body">
                            <h4>
                                ${escapeHTML(a.title)}
                                ${unread ? '<span class="status">New</span>' : ""}
                            </h4>
                            <p>${escapeHTML(a.message)}</p>
                            <div class="announcement-item-meta">Posted: ${escapeHTML(a.date || "System Update")}</div>
                        </div>
                        ${unread ? `
                            <button type="button" class="btn-sm btn-outline" data-mark-read-index="${idx}">
                                Mark as read
                            </button>
                        ` : `<span class="text-muted" style="font-size:12px;">Read</span>`}
                    </div>
                `;
            }).join("");
    }

    function agencyRows() {
        if (!agencies.length) {
            return `<tr><td colspan="${isAdmin() ? 5 : 4}">No agencies registered yet.</td></tr>`;
        }

        return agencies.map((agency, index) => `
            <tr>
                <td><strong>${escapeHTML(agency.name)}</strong></td>
                <td>${escapeHTML(agency.contactPerson)}</td>
                <td>${escapeHTML(agency.email)}</td>
                <td>
                    <span class="status ${statusClass(agency.status)}">
                        ${escapeHTML(agency.status)}
                    </span>
                </td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm primary-button"
                                data-agency-action="edit" data-agency-index="${index}">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-danger"
                                data-agency-action="delete" data-agency-index="${index}">
                                Delete
                            </button>
                            <button type="button" class="btn-sm btn-secondary"
                                data-agency-action="toggle" data-agency-index="${index}">
                                ${agency.status === "Active" ? "Deactivate" : "Activate"}
                            </button>
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function governanceRows() {
        if (!governanceRecords.length) {
            return `<tr><td colspan="${isAdmin() ? 4 : 3}">No governance records have been added yet.</td></tr>`;
        }

        return governanceRecords.map((record, index) => `
            <tr>
                <td><strong>${escapeHTML(record.name)}</strong></td>
                <td>${escapeHTML(record.description)}</td>
                <td>
                    <span class="status ${statusClass(record.status)}">
                        ${escapeHTML(record.status)}
                    </span>
                </td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm primary-button"
                                data-governance-action="edit" data-governance-index="${index}">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-danger"
                                data-governance-action="delete" data-governance-index="${index}">
                                Delete
                            </button>
                            <button type="button" class="btn-sm btn-secondary"
                                data-governance-action="toggle" data-governance-index="${index}">
                                ${record.status === "Active" ? "Deactivate" : "Activate"}
                            </button>
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function visibleAssessments() {
        if (isAdmin()) {
            return assessments.map((assessment, index) => ({
                ...assessment,
                originalIndex: index
            }));
        }

        const userEmail = (currentUser?.email || "").toLowerCase();

        return assessments
            .map((assessment, index) => ({
                ...assessment,
                originalIndex: index
            }))
            .filter(assessment =>
                (assessment.email || "").toLowerCase() === userEmail
            );
    }

    function assessmentRows() {
        const records = visibleAssessments();

        if (!records.length) {
            return `<tr><td colspan="${isAdmin() ? 5 : 4}">No assessment records found.</td></tr>`;
        }

        return records.map(assessment => `
            <tr>
                <td><strong>${escapeHTML(assessment.participant)}</strong></td>
                <td>${escapeHTML(assessment.training)}</td>
                <td>
                    ${assessment.score === "" || assessment.score === null
                        ? "--"
                        : escapeHTML(assessment.score) + "%"}
                </td>
                <td>
                    <span class="status ${statusClass(assessment.result)}">
                        ${escapeHTML(assessment.result)}
                    </span>
                </td>
                ${isAdmin() ? `
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm primary-button"
                                data-assessment-action="edit"
                                data-assessment-index="${assessment.originalIndex}">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-danger"
                                data-assessment-action="delete"
                                data-assessment-index="${assessment.originalIndex}">
                                Delete
                            </button>
                        </div>
                    </td>
                ` : ""}
            </tr>
        `).join("");
    }

    function participantSelectOptions() {
        if (!participants.length) {
            return '<option value="">No participants available</option>';
        }

        return participants.map((participant, index) => `
            <option value="${index}">
                ${escapeHTML(participant.name)} - ${escapeHTML(participant.program || "No program")}
            </option>
        `).join("");
    }

    function visibleCompletionRecords() {
        if (isAdmin()) {
            return completionRecords.map((record, index) => ({
                ...record,
                originalIndex: index
            }));
        }

        const userEmail = (currentUser?.email || "").toLowerCase();

        return completionRecords
            .map((record, index) => ({
                ...record,
                originalIndex: index
            }))
            .filter(record =>
                (record.email || "").toLowerCase() === userEmail
            );
    }

    function completionRows() {
        const records = visibleCompletionRecords();

        if (!records.length) {
            return `<tr><td colspan="5">No training completion records found.</td></tr>`;
        }

        return records.map(record => `
            <tr>
                <td><strong>${escapeHTML(record.participant)}</strong></td>
                <td>${escapeHTML(record.training)}</td>
                <td>${escapeHTML(record.completionDate)}</td>
                <td>
                    <span class="status ${statusClass(record.status)}">
                        ${escapeHTML(record.status)}
                    </span>
                </td>
                <td>
                    <div class="action-group">
                        <button type="button" class="btn-sm btn-outline"
                            data-completion-action="certificate"
                            data-completion-index="${record.originalIndex}">
                            Certificate
                        </button>
                        ${isAdmin() ? `
                            <button type="button" class="btn-sm primary-button"
                                data-completion-action="edit"
                                data-completion-index="${record.originalIndex}">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-danger"
                                data-completion-action="delete"
                                data-completion-index="${record.originalIndex}">
                                Delete
                            </button>
                        ` : ""}
                    </div>
                </td>
            </tr>
        `).join("");
    }

    // --------------------------------------------------
    // REPORT DEFINITIONS
    // --------------------------------------------------

    const reportDefinitions = {
        programs: {
            title: "Training Program Reports",
            headers: ["Program Name", "Description", "Duration", "Status"],
            getRows: () => programs.map(p => [
                p.name, p.description, p.duration, "Open"
            ])
        },
        registrations: {
            title: "Participant Registration Reports",
            headers: ["Participant", "Training Program", "Email", "Agency", "Status"],
            getRows: () => registrations.map(p => [
                p.name, p.program, p.email, p.agency, p.status
            ])
        },
        attendance: {
            title: "Attendance Reports",
            headers: ["Participant", "Training Program", "Attendance", "Date & Time"],
            getRows: () => attendanceRecords.map(r => [
                r.name, r.program, r.status, r.dateTime
            ])
        },
        assessment: {
            title: "Assessment and Evaluation Reports",
            headers: ["Participant", "Training Program", "Score", "Result"],
            getRows: () => assessments.map(a => [
                a.participant,
                a.training,
                a.score === "" || a.score === null ? "--" : a.score + "%",
                a.result
            ])
        },
        completion: {
            title: "Training Completion Reports",
            headers: ["Participant", "Training Program", "Completion Date", "Status"],
            getRows: () => completionRecords.map(record => [
                record.participant,
                record.training,
                record.completionDate,
                record.status
            ])
        }
    };

    // --------------------------------------------------
    // BACKUP & RESTORE
    // --------------------------------------------------

    function sanitizeBackupValue(value) {
        const sensitiveKeyPattern = /password|passwd|passphrase|passcode|credential|secret|token|qr.?code|qr.?payload|api.?key|access.?key|signing.?key|private.?key|authorization|bearer|jwt|cookie|session|current.?user|verification.?code|recovery.?code|reset.?code|one.?time.?code|otp|(?:^|[^a-z])pin(?:$|[^a-z])|pin(?:code|number)/i;

        if (Array.isArray(value)) {
            return value.map(sanitizeBackupValue);
        }

        if (value && typeof value === "object") {
            return Object.keys(value).reduce((sanitized, key) => {
                if (!sensitiveKeyPattern.test(key) &&
                    !["_cloudId", "_ownerId", "_createdBy"].includes(key)) {
                    sanitized[key] = sanitizeBackupValue(value[key]);
                }
                return sanitized;
            }, {});
        }

        return value;
    }

    async function mergeRecordsToCloud(entries) {
        if (!isAdmin() || !supabaseClient || !currentUser?.id) {
            throw new Error("Only the designated Admin can import shared records.");
        }
        const rowsToInsert = [];
        let skipped = 0;
        let unownedPrivate = 0;
        const privateCollections = new Set([
            "participants", "registrations", "attendance", "assessments", "completions"
        ]);

        entries.forEach(([collection, records]) => {
            const existingRows = recordRowsByCollection.get(collection);
            if (!existingRows || !Array.isArray(records)) {
                throw new Error("Invalid record collection: " + collection);
            }
            const duplicateCounts = new Map();
            existingRows.forEach(existingRow => {
                const existingPayload = { ...existingRow.payload };
                delete existingPayload.__deleted;
                const signature = stableSerialize(existingPayload);
                duplicateCounts.set(signature, (duplicateCounts.get(signature) || 0) + 1);
            });
            records.forEach(sourceRecord => {
                if (!sourceRecord || typeof sourceRecord !== "object" || Array.isArray(sourceRecord)) {
                    throw new Error("The " + collection + " collection contains an invalid record.");
                }
                const record = { ...sourceRecord };
                const payload = getRecordPayload(record, collection);
                const signature = stableSerialize(payload);
                const matchingExisting = duplicateCounts.get(signature) || 0;
                if (matchingExisting > 0) {
                    duplicateCounts.set(signature, matchingExisting - 1);
                    skipped += 1;
                    return;
                }
                const ownerId = getRecordOwnerId(record, collection, null);
                if (privateCollections.has(collection) && !ownerId) unownedPrivate += 1;
                const recordId = "import-" + (window.crypto?.randomUUID
                    ? window.crypto.randomUUID()
                    : Date.now().toString(36) + Math.random().toString(36).slice(2));
                rowsToInsert.push({
                    collection,
                    record_id: recordId,
                    payload,
                    owner_id: ownerId,
                    created_by: currentUser.id
                });
            });
        });

        if (!rowsToInsert.length) {
            return { inserted: 0, skipped, unownedPrivate };
        }
        if (sharedRecordSavePending) {
            throw new Error("Another shared-data save is in progress. Please retry the import.");
        }
        sharedRecordSavePending = true;
        beginSync("Merging records into Supabase...");
        let inserted = 0;
        try {
            for (let offset = 0; offset < rowsToInsert.length; offset += 250) {
                const batch = rowsToInsert.slice(offset, offset + 250);
                const { data, error } = await supabaseClient.from("app_records")
                    .insert(batch)
                    .select("collection,record_id,payload,owner_id,created_by");
                if (error) throw error;
                inserted += data?.length || batch.length;
                (data || []).forEach(row => {
                    recordRowsByCollection.get(row.collection).set(row.record_id, row);
                });
            }
            await loadSupabaseWorkspace(currentSession);
            return { inserted, skipped, unownedPrivate };
        } catch (error) {
            if (inserted) {
                try {
                    await loadSupabaseWorkspace(currentSession);
                } catch (refreshError) {
                    console.error("Unable to refresh after a partial import:", refreshError);
                }
                if (inserted === rowsToInsert.length) {
                    throw new Error(`All ${inserted} record(s) were inserted, but the workspace could not be refreshed: ${error.message}`);
                }
                throw new Error(`Partial import: ${inserted} record(s) were inserted before the error: ${error.message}`);
            }
            throw error;
        } finally {
            sharedRecordSavePending = false;
            endSync();
        }
    }

    async function importLegacyLocalData() {
        const collectionKeys = [
            "programs", "participants", "registrations", "attendance", "schedules",
            "announcements", "agencies", "governance", "assessments", "completions"
        ];
        const entries = collectionKeys.map(collection => [
            collection,
            loadSavedData(STORAGE_KEYS[collection], [])
        ]);
        const result = await mergeRecordsToCloud(entries);
        let photoResult = { uploaded: 0, skipped: 0 };
        let photoError = null;
        try {
            photoResult = await importLegacyProfilePhotos();
        } catch (error) {
            photoError = error;
            console.error("Profile photo import failed after record merge:", error);
        }
        const suffix = result.unownedPrivate
            ? ` ${result.unownedPrivate} private record(s) had no matching profile and remain Admin-only.`
            : "";
        if (photoError) {
            showToast(
                `Records were merged (${result.inserted} inserted; ${result.skipped} duplicates skipped), but profile photo import failed: ${photoError.message}. Existing browser data was not changed.${suffix}`,
                "error"
            );
        } else {
            showToast(
                `Local browser data merged: ${result.inserted} new record(s), ${result.skipped} duplicate(s) skipped; ${photoResult.uploaded} profile photo(s) uploaded, ${photoResult.skipped} skipped. Existing browser data was not changed. User accounts and passwords were not imported.${suffix}`,
                "success"
            );
        }
    }

    async function importLegacyProfilePhotos() {
        const photos = loadObjectData(STORAGE_KEYS.profilePhotos, {});
        const profilesByEmail = new Map(users.map(user => [
            String(user.email || "").toLowerCase(),
            user
        ]));
        const storage = supabaseClient.storage.from("profile-photos");
        let uploaded = 0;
        let skipped = 0;

        beginSync("Importing saved profile photos...");
        try {
            for (const [email, photo] of Object.entries(photos)) {
                const profile = profilesByEmail.get(email.toLowerCase());
                if (!profile || typeof photo !== "string" || !photo.startsWith("data:image/")) {
                    skipped += 1;
                    continue;
                }
                const path = `${profile.id}/profile.jpg`;
                const { data: files, error: lookupError } = await storage.list(profile.id, {
                    limit: 100,
                    search: "profile.jpg"
                });
                if (lookupError) throw lookupError;
                if ((files || []).some(file => file.name === "profile.jpg")) {
                    skipped += 1;
                    continue;
                }
                const response = await fetch(photo);
                if (!response.ok) throw new Error("A saved profile photo could not be read.");
                const blob = await response.blob();
                if (blob.size > 10 * 1024 * 1024) {
                    skipped += 1;
                    continue;
                }
                const { error: uploadError } = await storage.upload(path, blob, {
                    contentType: blob.type || "image/jpeg",
                    upsert: false
                });
                if (uploadError) throw uploadError;
                uploaded += 1;
            }
            if (uploaded && currentUser?.id) {
                await refreshProfilePhoto(currentUser);
                updateProfileMenu(currentUser);
            }
        } finally {
            endSync();
        }
        return { uploaded, skipped };
    }

    function downloadDataBackup() {
        try {
            const userProfiles = users.map(user => ({
                name: user.name || "",
                email: user.email || "",
                contact: user.contact || "",
                role: user.role || "",
                status: user.status || ""
            }));

            const backupData = sanitizeBackupValue({
                backupFormat: "textilelearn-supabase-v1",
                backupDate: new Date().toISOString(),
                programs,
                participants,
                registrations,
                attendance: attendanceRecords,
                schedules,
                announcements,
                userProfiles,
                agencies,
                governance: governanceRecords,
                assessments,
                completions: completionRecords,
                systemSettings: loadSystemSettings(),
                notificationSettings: loadNotificationSettings()
            });

            const backupBlob = new Blob(
                [JSON.stringify(backupData, null, 2)],
                { type: "application/json" }
            );
            const backupUrl = URL.createObjectURL(backupBlob);
            const downloadAnchor = document.createElement("a");
            downloadAnchor.href = backupUrl;
            downloadAnchor.download = "textilelearn_backup_" +
                new Date().toISOString().slice(0, 10) + ".json";
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            window.setTimeout(() => URL.revokeObjectURL(backupUrl), 1000);
            showToast(
                "Supabase data backup downloaded. Passwords, credentials, session data, profile photos, and QR tokens were excluded.",
                "success"
            );
        } catch (error) {
            console.error("Backup export error:", error);
            showToast("Unable to download the safe backup: " + error.message, "error");
        }
    }

    async function restoreDataBackup(file) {
        if (!file) return;
        try {
            const backup = JSON.parse(await file.text());
            if (!backup || typeof backup !== "object" || Array.isArray(backup)) {
                throw new Error("Invalid backup file format.");
            }
            const collectionKeys = [
                "programs", "participants", "registrations", "attendance", "schedules",
                "announcements", "agencies", "governance", "assessments", "completions"
            ];
            const entries = collectionKeys
                .filter(key => backup[key] !== undefined)
                .map(key => {
                    if (!Array.isArray(backup[key])) {
                        throw new Error("Invalid " + key + " collection in backup.");
                    }
                    return [key, backup[key]];
                });
            if (!entries.length) throw new Error("The backup contains no application records.");
            const result = await mergeRecordsToCloud(entries);
            showToast(
                `Backup merged into Supabase: ${result.inserted} new record(s), ${result.skipped} duplicate(s) skipped. Existing database records and browser data were not overwritten.`,
                "success"
            );
        } catch (error) {
            console.error("Backup import failed:", error);
            showToast("Backup could not be merged into Supabase: " + error.message, "error");
        }
    }

    // --------------------------------------------------
    // WEBSITE PAGES
    // --------------------------------------------------

    const ACTIVITY_TYPE_LABELS = {
        account: "Account",
        registration: "Training Registration",
        approval: "Approval / Rejection",
        schedule: "Schedule",
        attendance: "Attendance",
        announcement: "Announcement",
        assessment: "Assessment",
        completion: "Completion"
    };

    function buildRecentActivities() {
        const byKey = new Map();
        const addActivity = (key, type, title, description, occurredAt, page) => {
            const timestamp = Date.parse(occurredAt || "");
            if (!key || !Number.isFinite(timestamp) || byKey.has(key)) return;
            byKey.set(key, {
                key,
                type,
                title,
                description,
                occurredAt: new Date(timestamp).toISOString(),
                page
            });
        };
        const rowsFor = collection =>
            Array.from(recordRowsByCollection.get(collection)?.values() || [])
                .filter(row => row.payload && row.payload.__deleted !== true);
        const isLater = (later, earlier) => {
            const laterTime = Date.parse(later || "");
            const earlierTime = Date.parse(earlier || "");
            return Number.isFinite(laterTime) &&
                Number.isFinite(earlierTime) &&
                laterTime > earlierTime;
        };

        profileActivityRows.forEach(profile => {
            if (profile.role !== "User") return;
            const displayName = profile.full_name || profile.email || "User";
            addActivity(
                "profile:" + profile.id + ":created",
                "account",
                isAdmin() ? "New user account: " + displayName : "Your account was created",
                isAdmin() ? "A user account was registered." : "Your TextileLearn account is ready.",
                profile.created_at,
                isAdmin() ? "users" : "profile"
            );
        });

        rowsFor("registrations").forEach(row => {
            const record = row.payload;
            const program = record.program || "a training program";
            const participant = record.name || record.participant || "Participant";
            addActivity(
                "registration:" + row.record_id + ":submitted",
                "registration",
                "Training registration submitted",
                participant + " registered for " + program + ".",
                row.created_at,
                "registration"
            );
            if ((record.status === "Approved" || record.status === "Rejected") &&
                isLater(row.updated_at, row.created_at)) {
                addActivity(
                    "registration:" + row.record_id + ":status:" + record.status,
                    "approval",
                    "Registration " + record.status.toLowerCase(),
                    "The registration for " + program + " was " + record.status.toLowerCase() + ".",
                    row.updated_at,
                    "registration"
                );
            }
        });

        rowsFor("schedules").forEach(row => {
            const record = row.payload;
            const scheduleDescription = [
                record.date,
                record.time,
                record.venue
            ].filter(Boolean).join(" · ");
            addActivity(
                "schedule:" + row.record_id + ":created",
                "schedule",
                "Training schedule created",
                (record.program || "A training program") +
                    (scheduleDescription ? " — " + scheduleDescription : "."),
                row.created_at,
                "schedules"
            );
            if (isLater(row.updated_at, row.created_at)) {
                addActivity(
                    "schedule:" + row.record_id + ":updated:" + row.updated_at,
                    "schedule",
                    "Training schedule updated",
                    (record.program || "A training program") +
                        (scheduleDescription ? " — " + scheduleDescription : "."),
                    row.updated_at,
                    "schedules"
                );
            }
        });

        rowsFor("attendance").forEach(row => {
            const record = row.payload;
            addActivity(
                "attendance:" + row.record_id + ":created",
                "attendance",
                "Attendance recorded",
                (record.name || "Participant") + " — " +
                    (record.program || "training") + ": " +
                    (record.status || "Present") + ".",
                row.created_at,
                "attendance"
            );
        });

        rowsFor("announcements").forEach(row => {
            const record = row.payload;
            addActivity(
                "announcement:" + row.record_id + ":published",
                "announcement",
                "Announcement published",
                record.title || "A new TextileLearn announcement was published.",
                row.created_at,
                "announcements"
            );
        });

        rowsFor("assessments").forEach(row => {
            const record = row.payload;
            addActivity(
                "assessment:" + row.record_id + ":created",
                "assessment",
                "Assessment result available",
                (record.participant || "Participant") + " — " +
                    (record.training || "Training assessment") + ".",
                row.created_at,
                "assessment"
            );
        });

        rowsFor("completions").forEach(row => {
            const record = row.payload;
            addActivity(
                "completion:" + row.record_id + ":created",
                "completion",
                "Training completion record available",
                (record.participant || "Participant") + " — " +
                    (record.training || "Training program") +
                    (record.status ? ": " + record.status : "."),
                row.created_at,
                "records"
            );
        });

        return Array.from(byKey.values()).sort((left, right) =>
            Date.parse(right.occurredAt) - Date.parse(left.occurredAt) ||
            right.key.localeCompare(left.key)
        );
    }

    function formatActivityDate(value) {
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? "Date unavailable"
            : date.toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short"
            });
    }

    function renderActivityCards(activities, emptyMessage = "No recent activity recorded yet.") {
        if (!activities.length) {
            return `<p class="text-muted">${escapeHTML(emptyMessage)}</p>`;
        }
        return activities.map(activity => `
            <a class="activity-item activity-link" href="#${escapeHTML(activity.page)}"
                data-activity-key="${escapeHTML(activity.key)}">
                <span class="activity-dot ${["schedule", "announcement", "approval"].includes(activity.type) ? "ocean" : ""}"></span>
                <span class="activity-content">
                    <span class="activity-heading">
                        <span class="activity-title">${escapeHTML(activity.title)}</span>
                        <span class="activity-type-badge">${escapeHTML(ACTIVITY_TYPE_LABELS[activity.type] || "Activity")}</span>
                    </span>
                    <span class="activity-description">${escapeHTML(activity.description)}</span>
                    <time class="activity-date" datetime="${escapeHTML(activity.occurredAt)}">${escapeHTML(formatActivityDate(activity.occurredAt))}</time>
                </span>
            </a>
        `).join("");
    }

    function getFilteredRecentActivities() {
        const query = activitySearchQuery.trim().toLowerCase();
        return buildRecentActivities().filter(activity => {
            if (activityTypeFilter !== "all" && activity.type !== activityTypeFilter) return false;
            if (!query) return true;
            return [
                activity.title,
                activity.description,
                ACTIVITY_TYPE_LABELS[activity.type] || ""
            ].some(value => value.toLowerCase().includes(query));
        });
    }

    function renderActivityPanels() {
        if (activePageName === "dashboard") {
            const feed = document.getElementById("recent-activity-feed");
            if (feed) feed.innerHTML = renderActivityCards(buildRecentActivities().slice(0, 4));
        }
        if (activePageName === "recent-activities") {
            const activities = getFilteredRecentActivities();
            const list = document.getElementById("recent-activity-list");
            if (list) {
                list.innerHTML = renderActivityCards(
                    activities,
                    "No activities match your search or selected type."
                );
            }
            const count = document.getElementById("activity-result-count");
            if (count) {
                count.textContent = `Showing ${activities.length} activities`;
            }
        }
    }

    const pages = {
        dashboard: {
            title: "Dashboard",
            description: "Training activity overview and analytics",
            content: function () {
                const userEmail = (currentUser?.email || "").toLowerCase();

                const visibleParticipants = isAdmin()
                    ? participants
                    : participants.filter(p => (p.email || "").toLowerCase() === userEmail);

                const visibleRegistrations = isAdmin()
                    ? registrations
                    : registrations.filter(p => (p.email || "").toLowerCase() === userEmail);

                const visibleAttendance = isAdmin()
                    ? attendanceRecords
                    : attendanceRecords.filter(r => (r.email || "").toLowerCase() === userEmail);

                const settings = loadSystemSettings();

                return `
                    <!-- WELCOME SECTION & QUICK ACTIONS -->
                    <div class="welcome-section">
                        <div class="welcome-text">
                            <h2>Welcome back, ${escapeHTML(currentUser?.name || "User")}!</h2>
                            <p>Monitor training programs, schedules, and participant progress across ${escapeHTML(settings.systemName)}.</p>
                        </div>
                        <div class="quick-actions-bar">
                            <button type="button" class="primary-button" data-quick-nav="registration">
                                + Register Trainee
                            </button>
                            <button type="button" class="btn-ocean" data-quick-nav="attendance">
                                QR & Attendance
                            </button>
                            ${isAdmin() ? `
                                <button type="button" class="btn-outline" data-quick-nav="programs">
                                    Manage Programs
                                </button>
                            ` : ""}
                        </div>
                    </div>

                    <!-- MINIMAL STATISTIC CARDS -->
                    <div class="stats-grid">
                        <button type="button" class="stat-card stat-card-clickable" data-stat-nav="programs">
                            <div class="stat-info">
                                <p>${isAdmin() ? "Active Programs" : "Available Programs"}</p>
                                <h2>${programs.length}</h2>
                            </div>
                            <div class="stat-icon-box">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
                            </div>
                        </button>

                        <button type="button" class="stat-card stat-card-clickable" data-stat-nav="${isAdmin() ? "participants" : "registration"}">
                            <div class="stat-info">
                                <p>${isAdmin() ? "Registered Trainees" : "My Registrations"}</p>
                                <h2>${isAdmin() ? participants.length : visibleRegistrations.length}</h2>
                            </div>
                            <div class="stat-icon-box">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg>
                            </div>
                        </button>

                        <button type="button" class="stat-card stat-card-clickable" data-stat-nav="registration" data-stat-filter="Pending">
                            <div class="stat-info">
                                <p>${isAdmin() ? "Pending Requests" : "My Pending Requests"}</p>
                                <h2>${visibleRegistrations.filter(r => r.status === "Pending").length}</h2>
                            </div>
                            <div class="stat-icon-box">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                            </div>
                        </button>

                        <button type="button" class="stat-card stat-card-clickable" data-stat-nav="attendance">
                            <div class="stat-info">
                                <p>${isAdmin() ? "Attendance Records" : "My Attendance"}</p>
                                <h2>${visibleAttendance.length}</h2>
                            </div>
                            <div class="stat-icon-box">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                            </div>
                        </button>
                    </div>

                    <!-- CHARTS & RECENT ACTIVITIES -->
                    <div class="dashboard-grid-2col">
                        <div class="content-card" style="margin-bottom:0;">
                            <div class="card-header-flex">
                                <h3>Enrollment & Attendance Overview</h3>
                            </div>
                            <div class="chart-container">
                                <canvas id="dashboard-program-chart"></canvas>
                            </div>
                        </div>

                        <div class="content-card" style="margin-bottom:0;">
                            <div class="card-header-flex">
                                <h3>Recent Activities</h3>
                                <button type="button" class="btn-sm btn-outline" data-quick-nav="recent-activities">
                                    View Updates
                                </button>
                            </div>
                            <div class="activity-feed" id="recent-activity-feed">
                                ${renderActivityCards(buildRecentActivities().slice(0, 4))}
                            </div>
                        </div>
                    </div>

                    <!-- UPCOMING TRAINING SCHEDULES -->
                    <div class="content-card">
                        <div class="card-header-flex">
                            <h3>Upcoming Training Schedules</h3>
                            <button type="button" class="btn-sm btn-outline" data-quick-nav="schedules">
                                Full Schedule
                            </button>
                        </div>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Program Name</th>
                                        <th>Schedule</th>
                                        <th>Venue</th>
                                        <th>Enrolled</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${schedules.map(s => `
                                        <tr>
                                            <td><strong>${escapeHTML(s.program)}</strong></td>
                                            <td>${escapeHTML(s.date)} at ${escapeHTML(s.time)}</td>
                                            <td>${escapeHTML(s.venue)}</td>
                                            <td>${visibleParticipants.filter(p => p.program === s.program && p.status === "Approved").length}</td>
                                            <td><span class="status approved">Open</span></td>
                                        </tr>
                                    `).join("") || '<tr><td colspan="5">No upcoming schedules.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        "recent-activities": {
            title: "Recent Activities",
            description: "Search and review the latest activity available to your account",
            content: function () {
                const activities = getFilteredRecentActivities();
                return `
                    <div class="content-card">
                        <div class="card-header-flex">
                            <div>
                                <h3>All Recent Activities</h3>
                                <p class="text-muted">Activities are shown newest first and respect your account permissions.</p>
                            </div>
                            <button type="button" class="btn-sm btn-outline" data-quick-nav="dashboard">
                                Back to Dashboard
                            </button>
                        </div>
                        <div class="activity-filters">
                            <div class="form-group">
                                <label for="activity-search">Search activities</label>
                                <input id="activity-search" type="search" value="${escapeHTML(activitySearchQuery)}"
                                    placeholder="Search descriptions or activity types">
                            </div>
                            <div class="form-group">
                                <label for="activity-type-filter">Activity type</label>
                                <select id="activity-type-filter">
                                    <option value="all" ${activityTypeFilter === "all" ? "selected" : ""}>All types</option>
                                    ${Object.entries(ACTIVITY_TYPE_LABELS).map(([type, label]) => `
                                        <option value="${escapeHTML(type)}" ${activityTypeFilter === type ? "selected" : ""}>
                                            ${escapeHTML(label)}
                                        </option>
                                    `).join("")}
                                </select>
                            </div>
                        </div>
                        <p id="activity-result-count" class="text-muted" aria-live="polite">
                            Showing ${activities.length} activities
                        </p>
                        <div class="activity-feed" id="recent-activity-list">
                            ${renderActivityCards(activities, "No activities match your search or selected type.")}
                        </div>
                    </div>
                `;
            }
        },

        programs: {
            title: "Training Programs",
            description: "Create and view training programs",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add Training Program</h3>
                            <form id="program-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="program-name">Program Name</label>
                                        <input id="program-name" placeholder="Enter program name" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="program-duration">Duration</label>
                                        <input id="program-duration" placeholder="Example: 3 Days" required>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label for="program-description">Description</label>
                                    <textarea id="program-description" rows="3" placeholder="Enter program description" required></textarea>
                                </div>
                                <button type="submit" class="primary-button">Add Program</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Training Program List</h3>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Program Name</th>
                                        <th>Description</th>
                                        <th>Duration</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${programRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        schedules: {
            title: "Training Schedules",
            description: "Create and view training schedules",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add Training Schedule</h3>
                            <form id="schedule-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="schedule-program">Program</label>
                                        <select id="schedule-program" required>
                                            <option value="">Select program</option>
                                            ${programOptions()}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="schedule-venue">Venue</label>
                                        <input id="schedule-venue" placeholder="Example: Training Room 1" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="schedule-date">Date</label>
                                        <input type="date" id="schedule-date" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="schedule-time">Time</label>
                                        <input type="time" id="schedule-time" required>
                                    </div>
                                </div>
                                <button type="submit" class="primary-button">Add Schedule</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Training Schedule List</h3>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Program</th>
                                        <th>Date</th>
                                        <th>Time</th>
                                        <th>Venue</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${scheduleRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        participants: {
            title: "Participants",
            description: "View approved and registered participants",
            content: function () {
                return `
                    <div class="content-card">
                        <h3>Participant List</h3>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Email</th>
                                        <th>Contact</th>
                                        <th>Program</th>
                                        <th>Agency</th>
                                        <th>Status</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${participantRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        registration: {
            title: "Registration",
            description: "Submit and review participant registration requests",
            content: function () {
                const activeAgencies = agencyOptions();
                return `
                    <div class="content-card">
                        <h3>Participant Registration</h3>
                        <form id="registration-form">
                            <div class="form-grid-2">
                                <div class="form-group">
                                    <label for="participant-name">Full Name</label>
                                    <input id="participant-name"
                                        value="${escapeHTML(isAdmin() ? "" : currentUser?.name || "")}"
                                        required>
                                </div>

                                <div class="form-group">
                                    <label for="participant-email">Email</label>
                                    <input type="email" id="participant-email"
                                        value="${escapeHTML(isAdmin() ? "" : currentUser?.email || "")}"
                                        required>
                                </div>

                                <div class="form-group">
                                    <label for="participant-contact">Contact Number</label>
                                    <input id="participant-contact" placeholder="09XXXXXXXXX" required>
                                </div>

                                <div class="form-group">
                                    <label for="participant-program">Training Program</label>
                                    <select id="participant-program" required>
                                        <option value="">Select program</option>
                                        ${programOptions()}
                                    </select>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="participant-agency">Agency / Organization</label>
                                ${activeAgencies ? `
                                    <select id="participant-agency" required>
                                        <option value="">Select agency</option>
                                        ${activeAgencies}
                                    </select>
                                ` : `
                                    <input id="participant-agency" placeholder="Enter agency name" required>
                                `}
                            </div>

                            <button type="submit" class="primary-button">Submit Registration</button>
                        </form>
                    </div>

                    <div class="content-card">
                        <h3>${registrationStatusFilter === "Pending"
                            ? (isAdmin() ? "Pending Registration Requests" : "My Pending Requests")
                            : (isAdmin() ? "Registration Requests & Approval" : "My Registration Status")}</h3>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Program</th>
                                        <th>Email</th>
                                        <th>Agency</th>
                                        <th>Status</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${registrationRows(registrationStatusFilter)}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        attendance: {
            title: "QR Code & Attendance",
            description: "Generate participant QR codes and monitor training attendance",
            content: function () {
                const userEmail = (currentUser?.email || "").toLowerCase();

                const myParticipants = participants
                    .map((participant, index) => ({ participant, index }))
                    .filter(({ participant }) =>
                        (participant.email || "").toLowerCase() === userEmail &&
                        participant.status === "Approved"
                    );
                const myTraining = myParticipants.length === 1
                    ? myParticipants[0].participant
                    : null;

                return `
                    <div class="content-card">
                        <h3>${isAdmin() ? "Generate Participant QR Code" : "My QR Code"}</h3>

                        ${isAdmin() ? `
                            <p>Select a registered participant to generate their QR code.</p>
                            <div class="form-group">
                                <label for="qr-participant">Select Participant</label>
                                <select id="qr-participant">
                                    <option value="">Select a participant</option>
                                    ${participantSelectOptions()}
                                </select>
                            </div>
                            <button type="button" class="primary-button" id="generate-qr-button">
                                Generate Participant QR Code
                            </button>
                        ` : `
                            ${myParticipants.length ? `
                                <p>Select one of your approved training registrations to generate its attendance QR code.</p>
                                ${myParticipants.length > 1 ? `
                                    <div class="form-group">
                                        <label for="qr-participant">Approved training</label>
                                        <select id="qr-participant">
                                            ${myParticipants.map(({ participant, index }) => `
                                                <option value="${index}">
                                                    ${escapeHTML(participant.program || "No program")}
                                                </option>
                                            `).join("")}
                                        </select>
                                    </div>
                                ` : `
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label>Participant Name</label>
                                        <input value="${escapeHTML(myTraining.name || currentUser.name)}" disabled>
                                    </div>
                                    <div class="form-group">
                                        <label>Registered Training</label>
                                        <input value="${escapeHTML(myTraining.program || "No training program")}" disabled>
                                    </div>
                                </div>
                                `}
                                <button type="button" class="primary-button" id="generate-qr-button">
                                    Generate My QR Code
                                </button>
                            ` : `
                                <p>Your training registration must be approved before you can generate an attendance QR code.</p>
                                <button type="button" class="primary-button" disabled>
                                    Generate My QR Code
                                </button>
                            `}
                        `}

                        <div id="qr-result"></div>
                    </div>

                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Scan Participant QR Code</h3>
                            <p>Use Live Server (localhost) or HTTPS and allow camera access, or upload a QR image file.</p>

                            <div class="action-group">
                                <button type="button" class="primary-button" id="start-qr-scanner">
                                    Start Camera Scanner
                                </button>
                                <button type="button" class="btn-secondary" id="stop-qr-scanner" disabled>
                                    Stop Scanner
                                </button>
                            </div>

                            <div class="form-group" style="margin-top: 16px;">
                                <label for="qr-image-upload">Or Upload QR Code Image</label>
                                <input type="file" id="qr-image-upload" accept="image/*">
                            </div>

                            <div id="qr-reader"></div>
                            <div id="scan-result" role="status" aria-live="polite"></div>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Attendance Overview</h3>
                        <div class="stat-card" style="max-width: 260px;">
                            <div class="stat-info">
                                <p>Present (Scanned)</p>
                                <h2 id="attendance-present-count">
                                    ${isAdmin()
                                        ? attendanceRecords.length
                                        : attendanceRecords.filter(r =>
                                            (r.email || "").toLowerCase() === userEmail
                                        ).length}
                                </h2>
                            </div>
                            <div class="stat-icon-box">
                                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            </div>
                        </div>
                    </div>

                    <div class="content-card">
                        <h3>Attendance Records</h3>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Participant</th>
                                        <th>Training</th>
                                        <th>Attendance</th>
                                        <th>Date & Time</th>
                                    </tr>
                                </thead>
                                <tbody id="attendance-record-rows">
                                    ${attendanceRows()}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        assessment: {
            title: "Assessment & Evaluation",
            description: "Add, view, edit, and manage participant assessments",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add Assessment Record</h3>
                            <form id="assessment-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="assessment-participant">Select Participant</label>
                                        <select id="assessment-participant" required>
                                            <option value="">Select participant</option>
                                            ${participantSelectOptions()}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="assessment-training">Training Program</label>
                                        <select id="assessment-training" required>
                                            <option value="">Select training program</option>
                                            ${programOptions()}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="assessment-score">Assessment Score (0–100)</label>
                                        <input type="number" id="assessment-score" min="0" max="100" step="0.01" placeholder="Example: 90" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="assessment-result">Assessment Result</label>
                                        <select id="assessment-result" required>
                                            <option value="Passed">Passed</option>
                                            <option value="Failed">Failed</option>
                                        </select>
                                    </div>
                                </div>
                                <button type="submit" class="primary-button">Add Assessment</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Assessment Records</h3>
                        <p>
                            ${isAdmin()
                                ? "View and manage all participant assessment records."
                                : "View your assessment and evaluation results."}
                        </p>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Participant</th>
                                        <th>Training</th>
                                        <th>Score</th>
                                        <th>Result</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${assessmentRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        agency: {
            title: "Agency Management",
            description: "Add, view, edit, and manage participating agencies",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add New Agency</h3>
                            <form id="agency-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="agency-name">Agency Name</label>
                                        <input type="text" id="agency-name" placeholder="Enter agency name" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="agency-contact">Contact Person</label>
                                        <input type="text" id="agency-contact" placeholder="Enter contact person's name" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="agency-email">Email Address</label>
                                        <input type="email" id="agency-email" placeholder="Enter agency email" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="agency-status">Agency Status</label>
                                        <select id="agency-status" required>
                                            <option value="Active">Active</option>
                                            <option value="Inactive">Inactive</option>
                                        </select>
                                    </div>
                                </div>
                                <button type="submit" class="primary-button">Add Agency</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Agency Directory</h3>
                        <p>View participating agencies and organizations in the training program.</p>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Agency Name</th>
                                        <th>Contact Person</th>
                                        <th>Email</th>
                                        <th>Status</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${agencyRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        governance: {
            title: "Governance Management",
            description: "Add, view, edit, and manage governance policies and guidelines",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add Governance Record</h3>
                            <form id="governance-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="governance-name">Record Name</label>
                                        <input type="text" id="governance-name" placeholder="Example: Training Policy" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="governance-status">Status</label>
                                        <select id="governance-status" required>
                                            <option value="Active">Active</option>
                                            <option value="For Review">For Review</option>
                                            <option value="Inactive">Inactive</option>
                                        </select>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label for="governance-description">Description</label>
                                    <textarea id="governance-description" rows="4" placeholder="Enter the policy or guideline description" required></textarea>
                                </div>
                                <button type="submit" class="primary-button">Add Governance Record</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Governance Records Directory</h3>
                        <p>View system policies, procedures, and guidelines.</p>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Record Name</th>
                                        <th>Description</th>
                                        <th>Status</th>
                                        ${isAdmin() ? "<th>Actions</th>" : ""}
                                    </tr>
                                </thead>
                                <tbody>${governanceRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        records: {
            title: "Completion Records",
            description: "Add, view, edit, and manage training completion records",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add Training Completion Record</h3>
                            <form id="completion-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="completion-participant">Select Participant</label>
                                        <select id="completion-participant" required>
                                            <option value="">Select participant</option>
                                            ${participantSelectOptions()}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="completion-training">Training Program</label>
                                        <select id="completion-training" required>
                                            <option value="">Select training program</option>
                                            ${programOptions()}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="completion-date">Completion Date</label>
                                        <input type="date" id="completion-date" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="completion-status">Completion Status</label>
                                        <select id="completion-status" required>
                                            <option value="Completed">Completed</option>
                                            <option value="In Progress">In Progress</option>
                                            <option value="Not Completed">Not Completed</option>
                                        </select>
                                    </div>
                                </div>
                                <button type="submit" class="primary-button">Add Completion Record</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <h3>Training Completion Records</h3>
                        <p>
                            ${isAdmin()
                                ? "View and manage all participant training completion records."
                                : "View your own training completion records."}
                        </p>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Participant</th>
                                        <th>Training Program</th>
                                        <th>Completion Date</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>${completionRows()}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        announcements: {
            title: "Announcements",
            description: "Create and view training announcements and notifications",
            content: function () {
                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>Add New Announcement</h3>
                            <form id="announcement-form">
                                <div class="form-group">
                                    <label for="announcement-title">Announcement Title</label>
                                    <input id="announcement-title" placeholder="Enter announcement title" required>
                                </div>
                                <div class="form-group">
                                    <label for="announcement-message">Announcement Message</label>
                                    <textarea id="announcement-message" rows="4" placeholder="Enter announcement message" required></textarea>
                                </div>
                                <button type="submit" class="primary-button">Post Announcement</button>
                            </form>
                        </div>
                    ` : ""}

                    <div class="content-card">
                        <div class="card-header-flex">
                            <h3>Latest Announcements & Notifications</h3>
                            <button type="button" class="btn-sm btn-outline" id="page-mark-all-read">
                                Mark all as read
                            </button>
                        </div>
                        <div id="announcement-list">${announcementCards()}</div>
                    </div>
                `;
            }
        },

        reports: {
            title: "Reports",
            description: "Download training, participant, attendance, assessment, and completion reports",
            content: `
                <div class="content-card">
                    <h3>Reports Generation</h3>
                    <p>Select a report category, then choose PDF or Excel format to download.</p>
                    <div class="report-export-list">
                        ${Object.keys(reportDefinitions).map(type => `
                            <div class="report-export-item">
                                <h4>${escapeHTML(reportDefinitions[type].title)}</h4>
                                <div class="action-group">
                                    <button type="button" class="btn-sm primary-button"
                                        data-export-format="pdf"
                                        data-report-type="${type}">
                                        PDF
                                    </button>
                                    <button type="button" class="btn-sm btn-ocean"
                                        data-export-format="excel"
                                        data-report-type="${type}">
                                        Excel
                                    </button>
                                </div>
                            </div>
                        `).join("")}
                    </div>
                </div>
            `
        },

        users: {
            title: "User Management",
            description: "Manage existing Supabase account profiles",
            content: function () {
                return `
                    <div class="content-card">
                        <h3>Account Registration</h3>
                        <p>New accounts register through the sign-up form and receive the User role. This page manages existing profiles only; passwords and Auth accounts are managed by Supabase.</p>
                    </div>

                    <div class="content-card">
                        <h3>User Account Directory</h3>
                        <div class="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Profile</th>
                                        <th>Name</th>
                                        <th>Role</th>
                                        <th>Email</th>
                                        <th>Contact Number</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${users.map((u, index) => `
                                        <tr>
                                            <td>${getProfileAvatarMarkup(u, "user-directory-avatar")}</td>
                                            <td><strong>${escapeHTML(u.name)}</strong></td>
                                            <td>${escapeHTML(u.role)}</td>
                                            <td>${escapeHTML(u.email)}</td>
                                            <td>${escapeHTML(getUserContact(u) || "Not provided")}</td>
                                            <td><span class="status ${statusClass(u.status || "Active")}">${escapeHTML(u.status || "Active")}</span></td>
                                            <td>
                                                <div class="action-group">
                                                    <button type="button" class="btn-sm btn-secondary"
                                                        data-user-action="view"
                                                        data-user-index="${index}">
                                                        View Profile
                                                    </button>
                                                    <button type="button" class="btn-sm primary-button"
                                                        data-user-action="edit"
                                                        data-user-index="${index}">
                                                        Edit
                                                    </button>
                                                    <button type="button" class="btn-sm btn-secondary"
                                                        data-user-action="toggle"
                                                        data-user-index="${index}">
                                                        ${(u.status || "Active") === "Active" ? "Deactivate" : "Activate"}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join("") || '<tr><td colspan="7">No user accounts found.</td></tr>'}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
            }
        },

        profile: {
            title: "My Profile",
            description: "View and update your account information",
            content: function () {
                if (!currentUser) {
                    return '<div class="content-card"><p>Please log in to view your profile.</p></div>';
                }

                return `
                    <div class="content-card">
                        <h3>My Account Information</h3>
                        <form id="profile-form">
                            <div class="profile-photo-section">
                                <div class="profile-photo-avatar" id="profile-photo-avatar" role="img" aria-label="Profile picture preview">
                                    <img alt="" hidden>
                                    <span></span>
                                </div>
                                <div class="profile-photo-controls">
                                    <label for="profile-photo-input">Profile Picture</label>
                                    <input id="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif">
                                    <p class="text-muted">Choose a JPG, PNG, WebP, or GIF image up to 10 MB. Images are stored securely in Supabase Storage.</p>
                                    <button type="button" id="remove-profile-photo-btn" class="btn-sm btn-secondary">Remove Photo</button>
                                </div>
                            </div>
                            <div class="form-grid-2">
                                <div class="form-group">
                                    <label for="profile-name">Full Name</label>
                                    <input id="profile-name" value="${escapeHTML(currentUser.name || "")}" required>
                                </div>
                                <div class="form-group">
                                    <label for="profile-email">Email Address</label>
                                    <input id="profile-email" type="email" value="${escapeHTML(currentUser.email || "")}" readonly>
                                </div>
                                <div class="form-group">
                                    <label for="profile-contact">Contact Number</label>
                                    <input id="profile-contact" type="tel" maxlength="24" value="${escapeHTML(getUserContact(currentUser))}" placeholder="Optional">
                                </div>
                            </div>
                            <div class="form-group">
                                <label for="profile-role">Account Role</label>
                                <input id="profile-role" value="${escapeHTML(currentUser.role || "User")}" disabled>
                            </div>
                            <button type="submit" class="primary-button">Save Profile Changes</button>
                        </form>
                    </div>
                `;
            }
        },

        settings: {
            title: "System Settings",
            description: "Manage system configuration, notifications, and data backups",
            content: function () {
                const settings = loadSystemSettings();
                const notifSettings = loadNotificationSettings();

                return `
                    ${isAdmin() ? `
                        <div class="content-card">
                            <h3>System Information</h3>
                            <form id="settings-form">
                                <div class="form-grid-2">
                                    <div class="form-group">
                                        <label for="setting-system-name">System Name</label>
                                        <input id="setting-system-name" value="${escapeHTML(settings.systemName)}" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="setting-system-type">System Type</label>
                                        <input id="setting-system-type" value="${escapeHTML(settings.systemType)}" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="setting-project">Project</label>
                                        <input id="setting-project" value="${escapeHTML(settings.project)}" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="setting-version">Version</label>
                                        <input id="setting-version" value="${escapeHTML(settings.version)}" required>
                                    </div>
                                </div>
                                <button type="submit" class="primary-button">Save Settings</button>
                            </form>
                        </div>

                        <div class="content-card">
                            <h3>Notification Settings</h3>
                            <form id="notification-settings-form">
                                <div class="form-group" style="display:flex;align-items:center;gap:10px;">
                                    <input type="checkbox" id="notif-email" ${notifSettings.email ? "checked" : ""}>
                                    <label for="notif-email" style="margin:0;">Enable Email Notifications</label>
                                </div>
                                <div class="form-group" style="display:flex;align-items:center;gap:10px;">
                                    <input type="checkbox" id="notif-sms" ${notifSettings.sms ? "checked" : ""}>
                                    <label for="notif-sms" style="margin:0;">Enable SMS Notifications</label>
                                </div>
                                <div class="form-group" style="display:flex;align-items:center;gap:10px;">
                                    <input type="checkbox" id="notif-system" ${notifSettings.system ? "checked" : ""}>
                                    <label for="notif-system" style="margin:0;">Enable System Alerts</label>
                                </div>
                                <button type="submit" class="primary-button">Save Notification Settings</button>
                            </form>
                        </div>

                        <div class="content-card">
                            <h3>Data Backup & Recovery</h3>
                            <p>Download a backup of shared Supabase records or manually merge records and profile photos preserved in this browser. Imports add missing records/photos only; existing cloud data and browser storage are not overwritten. Passwords and local user accounts are never imported, and QR tokens are excluded from exported backups.</p>
                            <div class="action-group">
                                <button type="button" class="primary-button" id="download-backup-btn">Download Data Backup</button>
                                <button type="button" class="btn-ocean" id="import-local-data-btn">Import This Browser's Saved Records</button>
                                <label for="restore-backup-file" class="btn-label btn-ocean" style="cursor:pointer;margin:0;">
                                    Merge Backup into Supabase
                                </label>
                                <input type="file" id="restore-backup-file" accept=".json" hidden>
                            </div>
                        </div>
                    ` : `
                        <div class="content-card">
                            <h3>System & Preferences</h3>
                            <p><strong>System Name:</strong> ${escapeHTML(settings.systemName)}</p>
                            <p><strong>System Type:</strong> ${escapeHTML(settings.systemType)}</p>
                            <p><strong>Version:</strong> ${escapeHTML(settings.version)}</p>
                            <p class="text-muted" style="margin-top:12px;">System-wide configuration and backups are managed by Administrators.</p>
                        </div>
                    `}
                    <div class="content-card">
                        <h3>Notification Sound</h3>
                        <p>Choose whether TextileLearn plays a subtle sound for new notifications.</p>
                        <form id="notification-sound-form">
                            <div class="form-group" style="display:flex;align-items:center;gap:10px;">
                                <input type="checkbox" id="notification-sound-enabled" ${notifSettings.sound !== false ? "checked" : ""}>
                                <label for="notification-sound-enabled" style="margin:0;">Sound is ${notifSettings.sound !== false ? "On" : "Off"}</label>
                            </div>
                            <button type="submit" class="primary-button">Save Sound Preference</button>
                        </form>
                    </div>
                `;
            }
        }
    };

    // --------------------------------------------------
    // DISPLAY PAGE & ROUTE PROTECTION
    // --------------------------------------------------

    function showPage(pageName, statusFilter = "") {
        const requestedPage = String(pageName || "dashboard").replace(/^#/, "");
        const cleanPage = pages[requestedPage] ? requestedPage : "dashboard";

        if (!isAdmin() && ADMIN_ONLY_PAGES.has(cleanPage)) {
            showToast("Access denied: This page is restricted to Administrators.", "error");
            if (window.location.hash && window.location.hash !== "#dashboard") {
                window.location.hash = "#dashboard";
            }
            activePageName = "dashboard";
            renderPage("dashboard");
            syncActivityRealtimeSubscription("dashboard");
            return;
        }

        registrationStatusFilter =
            cleanPage === "registration" && statusFilter === "Pending" ? "Pending" : "";
        activePageName = cleanPage;
        renderPage(cleanPage);
        syncActivityRealtimeSubscription(cleanPage);
    }

    function renderPage(pageName) {
        const page = pages[pageName];
        if (!page) {
            renderPage("dashboard");
            return;
        }

        if (!pageTitle || !pageDescription || !pageContent) {
            console.error("Required page elements are missing from index.html.");
            return;
        }

        pageTitle.textContent = page.title;
        pageDescription.textContent = page.description;

        pageContent.innerHTML =
            typeof page.content === "function"
                ? page.content()
                : page.content;
        if (pageName === "profile") {
            updateAvatar(document.getElementById("profile-photo-avatar"), currentUser);
        }

        pageContent.querySelectorAll(".table-wrapper").forEach(wrapper => {
            const table = wrapper.querySelector("table");
            if (!table || !table.tBodies.length) return;

            const toolbar = document.createElement("div");
            toolbar.className = "table-toolbar";

            const search = document.createElement("input");
            search.type = "search";
            search.className = "table-search";
            search.placeholder = "Search this table";
            search.setAttribute("aria-label", "Search table rows");
            search.dataset.tableSearch = "true";

            toolbar.appendChild(search);
            wrapper.parentNode.insertBefore(toolbar, wrapper);
        });

        navLinks.forEach(link => {
            link.classList.toggle(
                "active",
                link.getAttribute("href") === "#" + pageName
            );
        });
        if (profileMenuTrigger) {
            profileMenuTrigger.classList.toggle(
                "active",
                pageName === "profile" || pageName === "settings"
            );
        }

        closeMobileSidebar();

        if (pageName === "dashboard") {
            renderDashboardChart();
        }
    }

    window.addEventListener("hashchange", function () {
        if (!currentUser) return;
        const hashPage = (window.location.hash || "#dashboard").replace(/^#/, "");
        showPage(hashPage);
    });

    // --------------------------------------------------
    // PDF AND EXCEL EXPORT
    // --------------------------------------------------

    const exportLibraryPromises = {};

    function loadExportLibrary(name, url, testFunction) {
        if (testFunction()) return Promise.resolve();
        if (exportLibraryPromises[name]) return exportLibraryPromises[name];

        exportLibraryPromises[name] = new Promise((resolve, reject) => {
            let script = document.querySelector('script[data-export-library="' + name + '"]');
            if (!script) {
                script = document.createElement("script");
                script.src = url;
                script.async = true;
                script.setAttribute("data-export-library", name);
                document.head.appendChild(script);
            }

            script.onload = () => {
                if (testFunction()) resolve();
                else reject(new Error(name + " library is unavailable."));
            };

            script.onerror = () => {
                exportLibraryPromises[name] = null;
                reject(new Error("Could not load " + name + ". Check your internet connection."));
            };
        });

        return exportLibraryPromises[name];
    }

    async function exportReport(reportType, format) {
        if (!isAdmin()) {
            showToast("Access denied: Only administrators can export reports.", "error");
            return;
        }

        const report = reportDefinitions[reportType];
        if (!report) {
            showToast("The selected report is not available.", "error");
            return;
        }

        const rows = report.getRows();
        const fileName = "textilelearn-" + reportType;

        try {
            if (format === "excel") {
                await loadExportLibrary(
                    "xlsx",
                    "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
                    () => !!window.XLSX
                );

                const worksheet = XLSX.utils.aoa_to_sheet([report.headers, ...rows]);
                const workbook = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(workbook, worksheet, "Report");
                XLSX.writeFile(workbook, fileName + ".xlsx");
                showToast("Excel report downloaded.", "success");

            } else if (format === "pdf") {
                await loadExportLibrary(
                    "jspdf",
                    "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js",
                    () => !!window.jspdf
                );

                await loadExportLibrary(
                    "autotable",
                    "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js",
                    () => !!(window.jspdf && window.jspdf.jsPDF.API.autoTable)
                );

                const doc = new window.jspdf.jsPDF();
                doc.text(report.title, 14, 15);
                doc.autoTable({
                    head: [report.headers],
                    body: rows,
                    startY: 22
                });
                doc.save(fileName + ".pdf");
                showToast("PDF report downloaded.", "success");
            }
        } catch (error) {
            console.error("Report export error:", error);
            showToast("Unable to export report: " + error.message, "error");
        }
    }

    // --------------------------------------------------
    // QR CODE SCANNER & ATTENDANCE
    // --------------------------------------------------

    function loadQrScannerLibrary() {
        if (window.Html5Qrcode) return Promise.resolve();
        if (scannerLibraryLoading) return scannerLibraryLoading;

        scannerLibraryLoading = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
            script.onload = () => window.Html5Qrcode ? resolve() : reject(new Error("QR scanner library unavailable."));
            script.onerror = () => reject(new Error("Could not load QR scanner library."));
            document.head.appendChild(script);
        }).finally(() => {
            scannerLibraryLoading = null;
        });

        return scannerLibraryLoading;
    }

    async function stopQrScanner() {
        if (qrScanner) {
            try { await qrScanner.stop(); } catch (e) { /* ignore */ }
            try { await qrScanner.clear(); } catch (e) { /* ignore */ }
            qrScanner = null;
        }

        const startButton = document.getElementById("start-qr-scanner");
        const stopButton = document.getElementById("stop-qr-scanner");
        if (startButton) startButton.disabled = false;
        if (stopButton) stopButton.disabled = true;
    }

    function renderAttendanceRecords() {
        const body = document.getElementById("attendance-record-rows");
        const count = document.getElementById("attendance-present-count");

        if (body) body.innerHTML = attendanceRows();

        if (count) {
            const visibleCount = isAdmin()
                ? attendanceRecords.length
                : attendanceRecords.filter(r =>
                    (r.email || "").toLowerCase() ===
                    (currentUser?.email || "").toLowerCase()
                ).length;

            count.textContent = String(visibleCount);
        }
    }

    async function markAttendance(decodedText) {
        if (attendanceProcessing) return;
        attendanceProcessing = true;
        const result = document.getElementById("scan-result");
        try {
            let info;

            try {
                info = JSON.parse(decodedText);
            } catch (error) {
                if (result) result.textContent = "This QR code is not a valid participant code.";
                return;
            }

            if (!info || info.system !== "TextileLearn") {
                if (result) result.textContent = "This QR code does not contain valid participant information.";
                return;
            }

            const participant = info.token
                ? participants.find(person => person.qrToken === info.token)
                : participants.find(person =>
                    person.name === info.participant &&
                    (person.email || "") === (info.email || "") &&
                    (person.program || "") === (info.program || "")
                );

            if (!participant) {
                if (result) result.textContent = "Participant not found. Please register and approve the participant first.";
                return;
            }

            const now = new Date();
            const dateKey =
                now.getFullYear() + "-" +
                String(now.getMonth() + 1).padStart(2, "0") + "-" +
                String(now.getDate()).padStart(2, "0");
            const participantEmail = (participant.email || "").toLowerCase();

            const alreadyMarked = attendanceRecords.some(record => {
                const sameParticipant = participantEmail
                    ? (record.email || "").toLowerCase() === participantEmail
                    : record.name === participant.name;
                return sameParticipant &&
                    record.program === (participant.program || "") &&
                    record.dateKey === dateKey;
            });

            if (alreadyMarked) {
                if (result) result.textContent = participant.name + " is already marked Present today.";
                await stopQrScanner();
                return;
            }

            const newRecord = {
                name: participant.name,
                email: participant.email || "",
                program: participant.program || "",
                status: "Present",
                dateKey: dateKey,
                dateTime: now.toLocaleString()
            };

            attendanceRecords.push(newRecord);

            if (!(await saveData(STORAGE_KEYS.attendance, attendanceRecords))) {
                attendanceRecords.pop();
                return;
            }

            renderAttendanceRecords();
            if (result) result.textContent = "Attendance recorded: " + participant.name + " — Present.";
            showToast("Attendance recorded for " + participant.name, "success");
            await stopQrScanner();
        } finally {
            attendanceProcessing = false;
        }
    }

    async function scanQrImage(file) {
        const result = document.getElementById("scan-result");
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            if (result) result.textContent = "Please select a valid QR code image.";
            return;
        }

        if (!isAdmin()) {
            if (result) result.textContent = "Only administrators can record attendance.";
            return;
        }

        try {
            if (result) result.textContent = "Reading QR code image. Please wait...";
            await stopQrScanner();
            await loadQrScannerLibrary();

            const imageScanner = new Html5Qrcode("qr-reader");
            try {
                const decodedText = await imageScanner.scanFile(file, true);
                await imageScanner.clear();
                await markAttendance(decodedText);
            } catch (error) {
                try { await imageScanner.clear(); } catch (e) { /* ignore */ }
                throw error;
            }
        } catch (error) {
            console.error("QR image scanning error:", error);
            if (result) result.textContent = "Unable to read the QR code. Please upload a clear QR code image.";
        }
    }

    async function startQrScanner() {
        const result = document.getElementById("scan-result");
        const startButton = document.getElementById("start-qr-scanner");
        const stopButton = document.getElementById("stop-qr-scanner");

        if (!result || !startButton || !stopButton) return;

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            result.textContent = "Camera access requires HTTPS or http://localhost.";
            return;
        }

        startButton.disabled = true;
        result.textContent = "Loading scanner. Please allow camera access.";

        try {
            await loadQrScannerLibrary();
            qrScanner = new Html5Qrcode("qr-reader");

            await qrScanner.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: { width: 250, height: 250 } },
                decodedText => markAttendance(decodedText),
                () => {}
            );

            stopButton.disabled = false;
            result.textContent = "Camera is active. Point it at a participant QR code.";
        } catch (error) {
            console.error("QR scanner error:", error);
            result.textContent = "Could not start the camera: " + (error.message || error);
            await stopQrScanner();
        }
    }

    // --------------------------------------------------
    // SHOW / HIDE PASSWORD TOGGLE
    // --------------------------------------------------

    function setPasswordVisibility(inputId, btn, show) {
        const input = document.getElementById(inputId);
        if (!input) return;

        input.type = show ? "text" : "password";

        if (btn) {
            btn.setAttribute("aria-pressed", String(show));
            btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
            btn.title = show ? "Hide password" : "Show password";
            btn.classList.toggle("is-visible", show);

            const eyeOpen = btn.querySelector(".icon-eye-open");
            const eyeClosed = btn.querySelector(".icon-eye-closed");
            if (eyeOpen && eyeClosed) {
                eyeOpen.style.display = show ? "none" : "inline-flex";
                eyeClosed.style.display = show ? "inline-flex" : "none";
            }
        }
    }

    document.addEventListener("click", function (event) {
        const toggleBtn = event.target.closest("[data-toggle-password]");
        if (!toggleBtn) return;

        event.preventDefault();
        const targetInputId = toggleBtn.getAttribute("data-toggle-password");
        const input = document.getElementById(targetInputId);
        if (!input) return;

        const shouldShow = input.type === "password";
        setPasswordVisibility(targetInputId, toggleBtn, shouldShow);
    });

    function resetAllPasswordToggles() {
        document.querySelectorAll("[data-toggle-password]").forEach(btn => {
            const targetId = btn.getAttribute("data-toggle-password");
            setPasswordVisibility(targetId, btn, false);
        });
    }

    // --------------------------------------------------
    // AUTHENTICATION
    // --------------------------------------------------

    function showAuth(view) {
        resetAllPasswordToggles();
        document.querySelectorAll("[data-auth-view]").forEach(form => {
            form.hidden = form.getAttribute("data-auth-view") !== view;
        });
    }

    function setAuthBusy(form, busy, label) {
        const submit = form?.querySelector('button[type="submit"]');
        if (!submit) return;
        if (busy) {
            submit.dataset.originalLabel = submit.textContent;
            submit.disabled = true;
            submit.textContent = label;
        } else {
            submit.disabled = false;
            if (submit.dataset.originalLabel) {
                submit.textContent = submit.dataset.originalLabel;
                delete submit.dataset.originalLabel;
            }
        }
    }

    function setAuthStatus(message, visible = true) {
        const status = document.getElementById("auth-status");
        if (!status) return;
        status.textContent = message;
        status.hidden = !visible;
    }

    let lastWorkspaceRefreshAt = 0;
    async function refreshWorkspaceFromSupabase() {
        const active = document.activeElement;
        const editing = active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
        if (editing || appDialog?.open || qrScanner || attendanceProcessing || !currentSession) return;
        if (Date.now() - lastWorkspaceRefreshAt < 5000) return;
        lastWorkspaceRefreshAt = Date.now();
        try {
            await loadSupabaseWorkspace(currentSession);
            if (pageTitle) {
                const activePage = Object.keys(pages).find(key => pages[key].title === pageTitle.textContent);
                if (activePage) showPage(activePage);
            }
        } catch (error) {
            console.error("Unable to refresh shared data:", error);
            if (/inactive|permitted TextileLearn role/i.test(error.message || "")) {
                await logout();
            }
            showToast("Shared data could not be refreshed: " + error.message, "error");
        }
    }

    function openApplication(user) {
        currentUser = user;
        updateNavigationVisibility();
        updateProfileMenu(user);
        closeProfileMenu();
        applyBranding();
        renderNotificationBell();

        if (authScreen) authScreen.style.display = "none";
        if (appContainer) appContainer.style.display = "flex";
        setAuthStatus("", false);

        if (headerUser) {
            headerUser.textContent = user.name + " (" + user.role + ")";
        }

        const requestedHash = (window.location.hash || "#dashboard").replace(/^#/, "");
        showPage(requestedHash || "dashboard");
        if (workspaceRefreshTimer) window.clearInterval(workspaceRefreshTimer);
        workspaceRefreshTimer = window.setInterval(refreshWorkspaceFromSupabase, 60000);
    }

    async function logout() {
        if (workspaceRefreshTimer) {
            window.clearInterval(workspaceRefreshTimer);
            workspaceRefreshTimer = null;
        }
        if (supabaseClient) {
            const { error } = await supabaseClient.auth.signOut({ scope: "local" });
            if (error) {
                console.error("Unable to log out:", error);
                showToast("Logout failed: " + error.message, "error");
                return false;
            }
        }
        stopQrScanner();
        stopNotificationRealtime();
        stopActivityRealtime();
        profileActivityRows.clear();
        recordRowsByCollection.forEach(rows => rows.clear());
        closeProfileMenu();
        currentUser = null;
        currentSession = null;
        notifications = [];
        renderNotificationBell();
        updateNavigationVisibility();
        toggleNotificationDropdown(true);

        if (appContainer) appContainer.style.display = "none";
        if (authScreen) authScreen.style.display = "flex";
        showAuth("login");
        return true;
    }

    document.addEventListener("click", function (event) {
        const authButton = event.target.closest("[data-show-auth]");
        if (authButton) {
            event.preventDefault();
            setAuthStatus("", false);
            showAuth(authButton.getAttribute("data-show-auth"));
            return;
        }

        if (event.target.closest("#show-reset")) {
            event.preventDefault();
            setAuthStatus("", false);
            showAuth("reset");
            return;
        }

        if (event.target.closest("#show-signup")) {
            event.preventDefault();
            setAuthStatus("", false);
            showAuth("signup");
            return;
        }

        if (event.target.closest("#show-login") ||
            event.target.closest("#reset-back-login") ||
            event.target.closest("#update-back-login")) {
            event.preventDefault();
            setAuthStatus("", false);
            showAuth("login");
            return;
        }

    });

    // LOGIN FORM
    const loginForm = document.getElementById("login-form");
    if (loginForm) {
        loginForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const emailInput = document.getElementById("login-email");
            const passwordInput = document.getElementById("login-password");
            const email = (emailInput ? emailInput.value : "").trim().toLowerCase();
            const password = passwordInput ? passwordInput.value : "";

            if (!email || !password) {
                showToast("Please enter both your email address and password.", "warning");
                return;
            }

            if (!isValidEmail(email)) {
                showToast("Please enter a valid email address.", "warning");
                return;
            }

            if (!supabaseClient) {
                showToast("The Supabase client could not be loaded. Check your connection and reload.", "error");
                return;
            }
            setAuthBusy(loginForm, true, "Signing in...");
            try {
                const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
                if (error) throw error;
                if (!data.session) throw new Error("Supabase did not return an authenticated session.");
                await loadSupabaseWorkspace(data.session);
                loginForm.reset();
                resetAllPasswordToggles();
                openApplication(currentUser);
                showToast("Welcome back, " + currentUser.name + "!", "success");
            } catch (error) {
                console.error("Supabase login failed:", error);
                showToast(error.message || "Sign in failed. Please try again.", "error");
            } finally {
                setAuthBusy(loginForm, false);
            }
        });
    }

    // SIGNUP FORM (Public signups always create User accounts)
    const signupForm = document.getElementById("signup-form");
    if (signupForm) {
        signupForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const name = (document.getElementById("signup-name")?.value || "").trim();
            const email = (document.getElementById("signup-email")?.value || "").trim().toLowerCase();
            const password = document.getElementById("signup-password")?.value || "";
            const confirmInput = document.getElementById("signup-confirm");
            const confirm = confirmInput ? confirmInput.value : password;

            if (!name) {
                return showToast("Please enter your full name.", "warning");
            }

            if (!email || !isValidEmail(email)) {
                return showToast("Please enter a valid email address.", "warning");
            }

            if (!password || password.length < 6) {
                return showToast("Password must be at least 6 characters long.", "warning");
            }

            if (password !== confirm) {
                return showToast("Passwords do not match.", "error");
            }

            if (!supabaseClient) {
                showToast("The Supabase client could not be loaded. Check your connection and reload.", "error");
                return;
            }
            setAuthBusy(signupForm, true, "Creating account...");
            try {
                const { data, error } = await supabaseClient.auth.signUp({
                    email,
                    password,
                    options: {
                        data: { full_name: name },
                        emailRedirectTo: window.location.href.split(/[?#]/)[0]
                    }
                });
                if (error) throw error;
                signupForm.reset();
                resetAllPasswordToggles();
                if (data.session) {
                    await loadSupabaseWorkspace(data.session);
                    openApplication(currentUser);
                    showToast("Account created as User.", "success");
                } else {
                    showAuth("login");
                    setAuthStatus("Check your email for the Supabase confirmation link, then sign in.", true);
                }
            } catch (error) {
                console.error("Supabase registration failed:", error);
                showToast(error.message || "Registration failed. Please try again.", "error");
            } finally {
                setAuthBusy(signupForm, false);
            }
        });
    }

    // RESET PASSWORD FORM
    const resetForm = document.getElementById("reset-form");
    if (resetForm) {
        resetForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            const email = (document.getElementById("reset-email")?.value || "").trim().toLowerCase();

            if (!email || !isValidEmail(email)) {
                return showToast("Please enter a valid registered email address.", "warning");
            }

            if (!supabaseClient) {
                showToast("The Supabase client could not be loaded. Check your connection and reload.", "error");
                return;
            }
            setAuthBusy(resetForm, true, "Sending link...");
            try {
                const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
                    redirectTo: window.location.href.split(/[?#]/)[0]
                });
                if (error) throw error;
                resetForm.reset();
                showAuth("login");
                setAuthStatus("If an account exists for that email, a password-reset link has been sent.", true);
            } catch (error) {
                console.error("Password recovery request failed:", error);
                showToast("Password-reset email could not be sent: " + error.message, "error");
            } finally {
                setAuthBusy(resetForm, false);
            }
        });
    }

    const updatePasswordForm = document.getElementById("update-password-form");
    if (updatePasswordForm) {
        updatePasswordForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            const password = document.getElementById("recovery-password")?.value || "";
            if (password.length < 6) {
                showToast("New password must be at least 6 characters.", "warning");
                return;
            }
            if (!supabaseClient) {
                showToast("The Supabase client could not be loaded. Check your connection and reload.", "error");
                return;
            }
            setAuthBusy(updatePasswordForm, true, "Updating password...");
            try {
                const { error } = await supabaseClient.auth.updateUser({ password });
                if (error) throw error;
                updatePasswordForm.reset();
                window.history.replaceState({}, document.title,
                    window.location.pathname + window.location.search);
                if (!await logout()) return;
                showToast("Password updated. Sign in with your new password.", "success");
            } catch (error) {
                console.error("Password update failed:", error);
                showToast("Password could not be updated: " + error.message, "error");
            } finally {
                setAuthBusy(updatePasswordForm, false);
            }
        });
    }

    // --------------------------------------------------
    // PAGE NAVIGATION
    // --------------------------------------------------

    navLinks.forEach(link => {
        link.addEventListener("click", function (event) {
            event.preventDefault();
            const pageName = this.getAttribute("href").substring(1);

            if (pageName !== "attendance") {
                stopQrScanner();
            }

            if (!isAdmin() && ADMIN_ONLY_PAGES.has(pageName)) {
                showToast("Access denied: This page is restricted to Administrators.", "error");
                return;
            }

            showPage(pageName);
        });
    });

    // --------------------------------------------------
    // DELEGATED CLICK ACTIONS
    // --------------------------------------------------

    if (pageContent) {
        pageContent.addEventListener("input", function (event) {
            const activitySearch = event.target.closest("#activity-search");
            if (activitySearch) {
                activitySearchQuery = activitySearch.value;
                renderActivityPanels();
                return;
            }

            const search = event.target.closest("[data-table-search]");
            if (!search) return;

            const wrapper = search.parentElement.nextElementSibling;
            const table = wrapper?.querySelector("table");
            if (!table || !table.tBodies.length) return;

            const query = search.value.trim().toLowerCase();
            Array.from(table.tBodies[0].rows).forEach(row => {
                row.hidden = query !== "" && !row.textContent.toLowerCase().includes(query);
            });
        });

        pageContent.addEventListener("click", async function (event) {

            if (event.target.closest("#remove-profile-photo-btn")) {
                if (await saveProfilePhoto("")) {
                    showToast("Profile picture removed.", "success");
                }
                return;
            }

            // DASHBOARD QUICK NAVIGATION
            const quickNav = event.target.closest("[data-quick-nav]");
            if (quickNav) {
                const targetPage = quickNav.getAttribute("data-quick-nav");
                if (targetPage) showPage(targetPage);
                return;
            }

            const statNav = event.target.closest("[data-stat-nav]");
            if (statNav) {
                const targetPage = statNav.getAttribute("data-stat-nav");
                const statusFilter = statNav.getAttribute("data-stat-filter") || "";
                if (targetPage) showPage(targetPage, statusFilter);
                return;
            }

            const programAction = event.target.closest("[data-program-action]");
            if (programAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage programs.", "error");
                const index = Number(programAction.getAttribute("data-program-index"));
                const program = programs[index];
                if (!program) return;

                if (programAction.getAttribute("data-program-action") === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Training Program",
                        fields: [
                            { name: "name", label: "Program name", value: program.name, required: true },
                            { name: "description", label: "Description", type: "textarea", value: program.description, required: true },
                            { name: "duration", label: "Duration", value: program.duration, required: true }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const name = values.name.trim();
                    const description = values.description.trim();
                    const duration = values.duration.trim();
                    if (!name || !description || !duration) {
                        return showToast("Complete all training program fields.", "warning");
                    }
                    if (programs.some((item, i) =>
                        i !== index && item.name.toLowerCase() === name.toLowerCase()
                    )) {
                        return showToast("A training program with this name already exists.", "error");
                    }

                    const oldName = program.name;
                    const nextPrograms = programs.map((item, i) =>
                        i === index ? { ...item, name, description, duration } : item
                    );
                    const nextSchedules = schedules.map(item =>
                        item.program === oldName ? { ...item, program: name } : item
                    );
                    const nextParticipants = participants.map(item =>
                        item.program === oldName ? { ...item, program: name } : item
                    );
                    const nextRegistrations = registrations.map(item =>
                        item.program === oldName ? { ...item, program: name } : item
                    );
                    const nextAttendance = attendanceRecords.map(item =>
                        item.program === oldName ? { ...item, program: name } : item
                    );
                    const nextAssessments = assessments.map(item =>
                        item.training === oldName ? { ...item, training: name } : item
                    );
                    const nextCompletions = completionRecords.map(item =>
                        item.training === oldName ? { ...item, training: name } : item
                    );

                    if (!(await saveDataBatch([
                        ["programs", nextPrograms],
                        ["schedules", nextSchedules],
                        ["participants", nextParticipants],
                        ["registrations", nextRegistrations],
                        ["attendance", nextAttendance],
                        ["assessments", nextAssessments],
                        ["completions", nextCompletions]
                    ]))) return;

                    replaceArrayContents(programs, nextPrograms);
                    replaceArrayContents(schedules, nextSchedules);
                    replaceArrayContents(participants, nextParticipants);
                    replaceArrayContents(registrations, nextRegistrations);
                    replaceArrayContents(attendanceRecords, nextAttendance);
                    replaceArrayContents(assessments, nextAssessments);
                    replaceArrayContents(completionRecords, nextCompletions);
                    showPage("programs");
                    showToast("Training program updated.", "success");
                    return;
                }

                if (programAction.getAttribute("data-program-action") === "delete") {
                    const name = program.name;
                    const hasRelatedRecords =
                        schedules.some(item => item.program === name) ||
                        participants.some(item => item.program === name) ||
                        registrations.some(item => item.program === name) ||
                        attendanceRecords.some(item => item.program === name) ||
                        assessments.some(item => item.training === name) ||
                        completionRecords.some(item => item.training === name);
                    if (hasRelatedRecords) {
                        return showToast("This program has related records. Keep it to preserve training history.", "warning");
                    }
                    if (!await confirmAction(`Delete the training program "${name}"?`, "Delete program")) return;

                    const nextPrograms = programs.filter((item, i) => i !== index);
                    if (!(await saveData(STORAGE_KEYS.programs, nextPrograms))) return;
                    replaceArrayContents(programs, nextPrograms);
                    showPage("programs");
                    showToast("Training program deleted.", "success");
                    return;
                }
            }

            const scheduleAction = event.target.closest("[data-schedule-action]");
            if (scheduleAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage schedules.", "error");
                const index = Number(scheduleAction.getAttribute("data-schedule-index"));
                const schedule = schedules[index];
                if (!schedule) return;

                if (scheduleAction.getAttribute("data-schedule-action") === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Training Schedule",
                        fields: [
                            {
                                name: "program",
                                label: "Training program",
                                type: "select",
                                value: schedule.program,
                                required: true,
                                options: programs.map(item => ({ value: item.name, label: item.name }))
                            },
                            { name: "date", label: "Date", type: "date", value: schedule.date, required: true },
                            { name: "time", label: "Time", type: "time", value: schedule.time, required: true },
                            { name: "venue", label: "Venue", value: schedule.venue, required: true }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const venue = values.venue.trim();
                    if (!values.program || !values.date || !values.time || !venue) {
                        return showToast("Complete all schedule fields.", "warning");
                    }
                    if (schedules.some((item, i) =>
                        i !== index &&
                        item.program === values.program &&
                        item.date === values.date &&
                        item.time === values.time
                    )) {
                        return showToast("A schedule already exists for this program at that date and time.", "error");
                    }

                    const nextSchedules = schedules.map((item, i) =>
                        i === index
                            ? { ...item, program: values.program, date: values.date, time: values.time, venue }
                            : item
                    );
                    if (!(await saveData(STORAGE_KEYS.schedules, nextSchedules))) return;
                    replaceArrayContents(schedules, nextSchedules);
                    showPage("schedules");
                    showToast("Training schedule updated.", "success");
                    return;
                }

                if (scheduleAction.getAttribute("data-schedule-action") === "delete") {
                    if (!await confirmAction(
                        `Delete the ${schedule.program} schedule on ${schedule.date}? Attendance and registration history will be kept.`,
                        "Delete schedule"
                    )) return;
                    const nextSchedules = schedules.filter((item, i) => i !== index);
                    if (!(await saveData(STORAGE_KEYS.schedules, nextSchedules))) return;
                    replaceArrayContents(schedules, nextSchedules);
                    showPage("schedules");
                    showToast("Training schedule deleted. Related history was preserved.", "success");
                    return;
                }
            }

            const participantAction = event.target.closest("[data-participant-action]");
            if (participantAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage participants.", "error");
                const index = Number(participantAction.getAttribute("data-participant-index"));
                const participant = participants[index];
                if (!participant) return;

                const email = (participant.email || "").toLowerCase();
                const program = participant.program || "";
                const matchesParticipant = record =>
                    email
                        ? (record.email || "").toLowerCase() === email
                        : record.name === participant.name;

                if (participantAction.getAttribute("data-participant-action") === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Participant",
                        description: "Participant email and training program are kept fixed to preserve linked records.",
                        fields: [
                            { name: "name", label: "Full name", value: participant.name, required: true },
                            { name: "contact", label: "Contact number", value: participant.contact, required: true },
                            { name: "agency", label: "Agency", value: participant.agency, required: true }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const name = values.name.trim();
                    const contact = values.contact.trim();
                    const agency = values.agency.trim();
                    if (!name || !contact || !agency) {
                        return showToast("Complete all participant fields.", "warning");
                    }

                    const nextParticipants = participants.map((item, i) =>
                        i === index ? { ...item, name, contact, agency } : item
                    );
                    const nextRegistrations = registrations.map(item =>
                        matchesParticipant(item) && item.program === program
                            ? { ...item, name, contact, agency }
                            : item
                    );
                    const nextAttendance = attendanceRecords.map(item =>
                        matchesParticipant(item) && item.program === program
                            ? { ...item, name }
                            : item
                    );
                    const nextAssessments = assessments.map(item =>
                        matchesParticipant(item) && item.training === program
                            ? { ...item, participant: name }
                            : item
                    );
                    const nextCompletions = completionRecords.map(item =>
                        matchesParticipant(item) && item.training === program
                            ? { ...item, participant: name }
                            : item
                    );

                    if (!(await saveDataBatch([
                        ["participants", nextParticipants],
                        ["registrations", nextRegistrations],
                        ["attendance", nextAttendance],
                        ["assessments", nextAssessments],
                        ["completions", nextCompletions]
                    ]))) return;

                    replaceArrayContents(participants, nextParticipants);
                    replaceArrayContents(registrations, nextRegistrations);
                    replaceArrayContents(attendanceRecords, nextAttendance);
                    replaceArrayContents(assessments, nextAssessments);
                    replaceArrayContents(completionRecords, nextCompletions);
                    showPage("participants");
                    showToast("Participant details and linked records updated.", "success");
                    return;
                }

                if (participantAction.getAttribute("data-participant-action") === "delete") {
                    const hasHistory =
                        attendanceRecords.some(item =>
                            matchesParticipant(item) && item.program === program
                        ) ||
                        assessments.some(item =>
                            matchesParticipant(item) && item.training === program
                        ) ||
                        completionRecords.some(item =>
                            matchesParticipant(item) && item.training === program
                        );
                    if (hasHistory) {
                        return showToast("This participant has attendance or training history. Keep the record to preserve history.", "warning");
                    }
                    if (!await confirmAction(
                        `Remove ${participant.name} from the participant list? Their registration will be marked Withdrawn.`,
                        "Remove participant"
                    )) return;

                    const nextParticipants = participants.filter((item, i) => i !== index);
                    const nextRegistrations = registrations.map(item =>
                        matchesParticipant(item) && item.program === program
                            ? { ...item, status: "Withdrawn" }
                            : item
                    );
                    if (!(await saveDataBatch([
                        ["participants", nextParticipants],
                        ["registrations", nextRegistrations]
                    ]))) return;
                    replaceArrayContents(participants, nextParticipants);
                    replaceArrayContents(registrations, nextRegistrations);
                    showPage("participants");
                    showToast("Participant removed; registration history was retained.", "success");
                    return;
                }
            }

            // MARK SINGLE ANNOUNCEMENT AS READ
            const markReadBtn = event.target.closest("[data-mark-read-index]");
            if (markReadBtn) {
                const idx = Number(markReadBtn.getAttribute("data-mark-read-index"));
                await markAnnouncementAsRead(idx);
                showPage("announcements");
                return;
            }

            // MARK ALL READ ON ANNOUNCEMENTS PAGE
            if (event.target.closest("#page-mark-all-read")) {
                await markAllAnnouncementsAsRead();
                return;
            }

            // REGISTRATION APPROVAL / REJECTION (ADMIN ONLY)
            const regAction = event.target.closest("[data-reg-action]");
            if (regAction) {
                if (!isAdmin()) {
                    return showToast("Unauthorized: Only administrators can approve or reject registrations.", "error");
                }

                const index = Number(regAction.getAttribute("data-reg-index"));
                const action = regAction.getAttribute("data-reg-action");
                const reg = registrations[index];
                if (!reg) return;

                const newStatus = action === "approve" ? "Approved" : "Rejected";
                const previousStatus = reg.status;
                reg.status = newStatus;

                const participantIdx = participants.findIndex(p =>
                    (p.email || "").toLowerCase() === (reg.email || "").toLowerCase() &&
                    p.program === reg.program
                );

                if (newStatus === "Approved") {
                    if (participantIdx !== -1) {
                        participants[participantIdx] = {
                            ...participants[participantIdx],
                            name: reg.name,
                            email: reg.email,
                            contact: reg.contact,
                            program: reg.program,
                            agency: reg.agency,
                            qrToken: participants[participantIdx].qrToken || reg.qrToken || createQrToken(),
                            status: "Approved"
                        };
                    } else {
                        participants.push({
                            name: reg.name,
                            email: reg.email,
                            contact: reg.contact,
                            program: reg.program,
                            agency: reg.agency,
                            qrToken: reg.qrToken || createQrToken(),
                            status: "Approved"
                        });
                    }
                } else if (newStatus === "Rejected" && participantIdx !== -1) {
                    participants.splice(participantIdx, 1);
                }

                if (!(await saveDataBatch([
                    ["registrations", registrations],
                    ["participants", participants]
                ]))) {
                    reg.status = previousStatus;
                    return;
                }

                showPage("registration", registrationStatusFilter);
                showToast("Registration marked as " + newStatus + ".", "success");
                return;
            }

            // AGENCY MANAGEMENT ACTIONS (ADMIN ONLY)
            const agencyAction = event.target.closest("[data-agency-action]");
            if (agencyAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage agencies.", "error");

                const index = Number(agencyAction.getAttribute("data-agency-index"));
                const action = agencyAction.getAttribute("data-agency-action");
                const agency = agencies[index];
                if (!agency) return;

                if (action === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Agency",
                        fields: [
                            { name: "name", label: "Agency name", value: agency.name, required: true },
                            { name: "contactPerson", label: "Contact person", value: agency.contactPerson, required: true },
                            { name: "email", label: "Email address", type: "email", value: agency.email, required: true }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const cleanName = values.name.trim();
                    const cleanContact = values.contactPerson.trim();
                    const cleanEmail = values.email.trim().toLowerCase();

                    if (!cleanName || !cleanContact || !cleanEmail) {
                        return showToast("Please complete all agency information.", "warning");
                    }
                    if (!isValidEmail(cleanEmail)) {
                        return showToast("Please enter a valid agency email address.", "warning");
                    }

                    if (agencies.some((a, i) => i !== index && a.name.toLowerCase() === cleanName.toLowerCase())) {
                        return showToast("An agency with this name already exists.", "error");
                    }

                    const oldAgency = { ...agency };
                    agency.name = cleanName;
                    agency.contactPerson = cleanContact;
                    agency.email = cleanEmail;

                    if (!(await saveData(STORAGE_KEYS.agencies, agencies))) {
                        Object.assign(agency, oldAgency);
                        return;
                    }

                    showPage("agency");
                    showToast("Agency updated successfully!", "success");
                    return;
                }

                if (action === "delete") {
                    if (participants.some(person => person.agency === agency.name) ||
                        registrations.some(registration => registration.agency === agency.name)) {
                        return showToast("This agency is used by participant records. Deactivate it instead to preserve history.", "warning");
                    }
                    if (!await confirmAction(`Delete ${agency.name}?`, "Delete agency")) return;
                    const removedAgency = agencies.splice(index, 1)[0];
                    if (!(await saveData(STORAGE_KEYS.agencies, agencies))) {
                        agencies.splice(index, 0, removedAgency);
                        return;
                    }
                    showPage("agency");
                    showToast("Agency deleted.", "success");
                    return;
                }

                if (action === "toggle") {
                    const oldStatus = agency.status;
                    agency.status = oldStatus === "Active" ? "Inactive" : "Active";
                    if (!(await saveData(STORAGE_KEYS.agencies, agencies))) {
                        agency.status = oldStatus;
                        return;
                    }
                    showPage("agency");
                    showToast("Agency status updated.", "success");
                    return;
                }
                return;
            }

            // GOVERNANCE MANAGEMENT ACTIONS (ADMIN ONLY)
            const governanceAction = event.target.closest("[data-governance-action]");
            if (governanceAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage governance records.", "error");

                const index = Number(governanceAction.getAttribute("data-governance-index"));
                const action = governanceAction.getAttribute("data-governance-action");
                const record = governanceRecords[index];
                if (!record) return;

                if (action === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Governance Record",
                        fields: [
                            { name: "name", label: "Record name", value: record.name, required: true },
                            { name: "description", label: "Description", type: "textarea", value: record.description, required: true },
                            {
                                name: "status",
                                label: "Status",
                                type: "select",
                                value: record.status,
                                required: true,
                                options: ["Active", "For Review", "Inactive"].map(value => ({ value, label: value }))
                            }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const cleanName = values.name.trim();
                    const cleanDescription = values.description.trim();
                    const cleanStatus = values.status;
                    const validStatuses = ["Active", "For Review", "Inactive"];

                    if (!cleanName || !cleanDescription) {
                        return showToast("Record name and description are required.", "warning");
                    }
                    if (!validStatuses.includes(cleanStatus)) {
                        return showToast("Please enter Active, For Review, or Inactive.", "warning");
                    }
                    if (governanceRecords.some((r, i) => i !== index && r.name.toLowerCase() === cleanName.toLowerCase())) {
                        return showToast("A governance record with this name already exists.", "error");
                    }

                    const oldRecord = { ...record };
                    record.name = cleanName;
                    record.description = cleanDescription;
                    record.status = cleanStatus;

                    if (!(await saveData(STORAGE_KEYS.governance, governanceRecords))) {
                        Object.assign(record, oldRecord);
                        return;
                    }

                    showPage("governance");
                    showToast("Governance record updated!", "success");
                    return;
                }

                if (action === "delete") {
                    if (!await confirmAction(`Delete ${record.name}?`, "Delete governance record")) return;
                    const removedRecord = governanceRecords.splice(index, 1)[0];
                    if (!(await saveData(STORAGE_KEYS.governance, governanceRecords))) {
                        governanceRecords.splice(index, 0, removedRecord);
                        return;
                    }
                    showPage("governance");
                    showToast("Governance record deleted.", "success");
                    return;
                }

                if (action === "toggle") {
                    const oldStatus = record.status;
                    record.status = oldStatus === "Active" ? "Inactive" : "Active";
                    if (!(await saveData(STORAGE_KEYS.governance, governanceRecords))) {
                        record.status = oldStatus;
                        return;
                    }
                    showPage("governance");
                    showToast("Governance status updated.", "success");
                    return;
                }
                return;
            }

            // ASSESSMENT MANAGEMENT ACTIONS (ADMIN ONLY)
            const assessmentAction = event.target.closest("[data-assessment-action]");
            if (assessmentAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage assessments.", "error");

                const index = Number(assessmentAction.getAttribute("data-assessment-index"));
                const action = assessmentAction.getAttribute("data-assessment-action");
                const assessment = assessments[index];
                if (!assessment) return;

                if (action === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Assessment",
                        fields: [
                            { name: "participant", label: "Participant name", value: assessment.participant, required: true },
                            { name: "training", label: "Training program", value: assessment.training, required: true },
                            { name: "score", label: "Score (0-100)", type: "number", value: assessment.score, min: 0, max: 100, step: 0.01 },
                            {
                                name: "result",
                                label: "Result",
                                type: "select",
                                value: assessment.result,
                                required: true,
                                options: ["Passed", "Failed", "Not Evaluated"].map(value => ({ value, label: value }))
                            }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const cleanParticipant = values.participant.trim();
                    const cleanTraining = values.training.trim();
                    const cleanResult = values.result;
                    const cleanScore = values.score.trim();
                    const validResults = ["Passed", "Failed", "Not Evaluated"];

                    if (!cleanParticipant || !cleanTraining) {
                        return showToast("Participant and training program are required.", "warning");
                    }
                    if (!validResults.includes(cleanResult)) {
                        return showToast("Please enter Passed, Failed, or Not Evaluated.", "warning");
                    }

                    let numericScore = "";
                    if (cleanResult === "Not Evaluated" && cleanScore === "") {
                        numericScore = "";
                    } else {
                        numericScore = Number(cleanScore);
                        if (cleanScore === "" || !Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
                            return showToast("Please enter a valid score from 0 to 100.", "warning");
                        }
                    }

                    const oldAssessment = { ...assessment };
                    assessment.participant = cleanParticipant;
                    assessment.training = cleanTraining;
                    assessment.score = numericScore;
                    assessment.result = cleanResult;

                    const matchingParticipant = participants.find(p =>
                        p.name.toLowerCase() === cleanParticipant.toLowerCase()
                    );
                    if (matchingParticipant) {
                        assessment.email = matchingParticipant.email || "";
                    }

                    if (!(await saveData(STORAGE_KEYS.assessments, assessments))) {
                        Object.assign(assessment, oldAssessment);
                        return;
                    }

                    showPage("assessment");
                    showToast("Assessment updated!", "success");
                    return;
                }

                if (action === "delete") {
                    if (!await confirmAction(
                        `Delete the assessment record for ${assessment.participant}?`,
                        "Delete assessment"
                    )) return;
                    const removedAssessment = assessments.splice(index, 1)[0];
                    if (!(await saveData(STORAGE_KEYS.assessments, assessments))) {
                        assessments.splice(index, 0, removedAssessment);
                        return;
                    }
                    showPage("assessment");
                    showToast("Assessment deleted.", "success");
                    return;
                }
                return;
            }

            // COMPLETION RECORD ACTIONS (ADMIN ONLY)
            const completionAction = event.target.closest("[data-completion-action]");
            if (completionAction) {
                const index = Number(completionAction.getAttribute("data-completion-index"));
                const action = completionAction.getAttribute("data-completion-action");
                const record = completionRecords[index];
                if (!record) return;

                if (action === "certificate") {
                    if (!isAdmin() &&
                        (record.email || "").toLowerCase() !== (currentUser?.email || "").toLowerCase()) {
                        return showToast("You can only view certificates for your own records.", "error");
                    }
                    if (String(record.status || "").toLowerCase() !== "completed") {
                        return showToast("A certificate is available only for completed training.", "warning");
                    }
                    const certificateWindow = window.open("", "_blank");
                    if (!certificateWindow) {
                        return showToast("Allow pop-ups to open and print the certificate.", "warning");
                    }
                    certificateWindow.opener = null;
                    certificateWindow.document.write(`<!doctype html>
                        <html lang="en">
                        <head>
                            <meta charset="utf-8">
                            <meta name="viewport" content="width=device-width, initial-scale=1">
                            <title>Training Certificate - ${escapeHTML(record.participant)}</title>
                            <style>
                                body{font-family:Georgia,serif;color:#303b46;margin:0;padding:40px;background:#f1f4f7}
                                .certificate{max-width:900px;margin:0 auto;padding:64px;border:12px double #526d82;background:#fff;text-align:center}
                                h1{color:#293b50;font-size:42px;margin:12px 0}
                                .name{font-size:34px;color:#526d82;margin:36px 0 16px}
                                .course{font-size:22px;font-weight:bold}
                                .date{margin:36px 0}
                                .print{border:0;background:#526d82;color:#fff;padding:12px 24px;border-radius:6px;cursor:pointer}
                                @media print{body{padding:0;background:#fff}.certificate{border-color:#526d82;max-width:none}.print{display:none}}
                            </style>
                        </head>
                        <body>
                            <main class="certificate">
                                <p>TEXTILELEARN</p>
                                <h1>Certificate of Completion</h1>
                                <p>This certificate is presented to</p>
                                <p class="name">${escapeHTML(record.participant)}</p>
                                <p>for successfully completing</p>
                                <p class="course">${escapeHTML(record.training)}</p>
                                <p class="date">Completed on ${escapeHTML(record.completionDate)}</p>
                                <button class="print" onclick="window.print()">Print Certificate</button>
                            </main>
                        </body>
                        </html>`);
                    certificateWindow.document.close();
                    return;
                }

                if (!isAdmin()) {
                    return showToast("Unauthorized: Only administrators can manage completion records.", "error");
                }

                if (action === "edit") {
                    const values = await showFormDialog({
                        title: "Edit Completion Record",
                        fields: [
                            { name: "participant", label: "Participant name", value: record.participant, required: true },
                            { name: "training", label: "Training program", value: record.training, required: true },
                            { name: "completionDate", label: "Completion date", type: "date", value: record.completionDate, required: true },
                            {
                                name: "status",
                                label: "Status",
                                type: "select",
                                value: record.status,
                                required: true,
                                options: ["Completed", "In Progress", "Not Completed"].map(value => ({ value, label: value }))
                            }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const cleanParticipant = values.participant.trim();
                    const cleanTraining = values.training.trim();
                    const cleanDate = values.completionDate;
                    const cleanStatus = values.status;
                    const validStatuses = ["Completed", "In Progress", "Not Completed"];

                    if (!cleanParticipant || !cleanTraining || !cleanDate) {
                        return showToast("Please complete all completion record fields.", "warning");
                    }
                    if (!isValidDateString(cleanDate)) {
                        return showToast("Please enter a valid date in YYYY-MM-DD format.", "warning");
                    }
                    if (!validStatuses.includes(cleanStatus)) {
                        return showToast("Please enter Completed, In Progress, or Not Completed.", "warning");
                    }

                    const oldRecord = { ...record };
                    record.participant = cleanParticipant;
                    record.training = cleanTraining;
                    record.completionDate = cleanDate;
                    record.status = cleanStatus;

                    const matchingParticipant = participants.find(p =>
                        p.name.toLowerCase() === cleanParticipant.toLowerCase()
                    );
                    if (matchingParticipant) {
                        record.email = matchingParticipant.email || "";
                    }

                    if (!(await saveData(STORAGE_KEYS.completions, completionRecords))) {
                        Object.assign(record, oldRecord);
                        return;
                    }

                    showPage("records");
                    showToast("Completion record updated!", "success");
                    return;
                }

                if (action === "delete") {
                    if (!await confirmAction(
                        `Delete the completion record for ${record.participant}?`,
                        "Delete completion record"
                    )) return;
                    const removedRecord = completionRecords.splice(index, 1)[0];
                    if (!(await saveData(STORAGE_KEYS.completions, completionRecords))) {
                        completionRecords.splice(index, 0, removedRecord);
                        return;
                    }
                    showPage("records");
                    showToast("Completion record deleted.", "success");
                    return;
                }
                return;
            }

            // USER ACCOUNT MANAGEMENT (ADMIN ONLY)
            const userAction = event.target.closest("[data-user-action]");
            if (userAction) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage user accounts.", "error");

                const index = Number(userAction.getAttribute("data-user-index"));
                const action = userAction.getAttribute("data-user-action");
                const user = users[index];
                if (!user) return;

                if (action === "edit") {
                    const values = await showFormDialog({
                        title: "Edit User Profile",
                        fields: [
                            { name: "name", label: "Full name", value: user.name, required: true },
                            { name: "contact", label: "Contact number", type: "tel", value: user.contact || "" }
                        ],
                        submitLabel: "Save changes"
                    });
                    if (!values) return;

                    const cleanName = values.name.trim();
                    const cleanContact = values.contact.trim();

                    if (!cleanName) {
                        return showToast("A full name is required.", "warning");
                    }
                    if (!isValidContactNumber(cleanContact)) {
                        return showToast("Enter a valid contact number using digits and common phone symbols.", "warning");
                    }
                    if (!await updateProfileRecord(user.id, { name: cleanName, contact: cleanContact })) return;

                    showPage("users");
                    showToast("User profile updated.", "success");
                }

                if (action === "view") {
                    await showUserProfileDialog(user);
                    return;
                }

                if (action === "toggle") {
                    const isActive = (user.status || "Active") === "Active";

                    if (isActive && currentUser?.id === user.id) {
                        return showToast("You cannot deactivate your own account.", "error");
                    }

                    if (isAdmin(user)) return showToast("The designated Admin account cannot be deactivated.", "error");
                    const nextStatus = isActive ? "Inactive" : "Active";
                    if (!await updateProfileStatus(user, nextStatus)) return;

                    showPage("users");
                    showToast("User status updated.", "success");
                }
                return;
            }

            // REPORT EXPORT (ADMIN ONLY)
            const exportButton = event.target.closest("[data-export-format]");
            if (exportButton) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can export reports.", "error");
                exportReport(
                    exportButton.getAttribute("data-report-type"),
                    exportButton.getAttribute("data-export-format")
                );
                return;
            }

            // DOWNLOAD BACKUP (ADMIN ONLY)
            if (event.target.closest("#download-backup-btn")) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can download data backups.", "error");
                downloadDataBackup();
                return;
            }

            if (event.target.closest("#import-local-data-btn")) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can import saved records.", "error");
                if (!await confirmAction(
                    "Merge saved application records from this browser into Supabase? Existing cloud records and all browser storage will remain unchanged. Local account credentials will not be imported.",
                    "Import saved browser records"
                )) return;
                try {
                    await importLegacyLocalData();
                } catch (error) {
                    console.error("Local browser data import failed:", error);
                    showToast("Saved browser records could not be imported: " + error.message, "error");
                }
                return;
            }

            // QR SCANNER START / STOP
            if (event.target.closest("#start-qr-scanner")) {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can scan attendance.", "error");
                startQrScanner();
                return;
            }

            if (event.target.closest("#stop-qr-scanner")) {
                stopQrScanner();
                const result = document.getElementById("scan-result");
                if (result) result.textContent = "Scanner stopped.";
                return;
            }

            // QR CODE GENERATION
            if (event.target.closest("#generate-qr-button")) {
                const result = document.getElementById("qr-result");
                if (!result) return;

                let participant = null;

                if (isAdmin()) {
                    const select = document.getElementById("qr-participant");
                    if (!select || select.value === "") {
                        return showToast("Please select a participant first.", "warning");
                    }
                    participant = participants[Number(select.value)];
                } else {
                    const userEmail = (currentUser?.email || "").toLowerCase();
                    const select = document.getElementById("qr-participant");
                    const approvedParticipants = participants
                        .map((person, index) => ({ person, index }))
                        .filter(({ person }) =>
                            (person.email || "").toLowerCase() === userEmail &&
                            person.status === "Approved"
                        );
                    const selectedIndex = select
                        ? Number(select.value)
                        : approvedParticipants[0]?.index;
                    participant = participants[selectedIndex];

                    if (!participant ||
                        (participant.email || "").toLowerCase() !== userEmail ||
                        participant.status !== "Approved") {
                        return showToast("An approved training registration is required before generating a QR code.", "warning");
                    }
                }

                if (!participant) {
                    return showToast("The selected participant could not be found.", "error");
                }

                if (!participant.qrToken && !isAdmin()) {
                    return showToast("Ask the Admin to generate a QR code for this existing participant record.", "warning");
                }
                if (!participant.qrToken) {
                    participant.qrToken = createQrToken();
                    if (!(await saveData(STORAGE_KEYS.participants, participants))) {
                        delete participant.qrToken;
                        return;
                    }
                }

                const qrInfo = { system: "TextileLearn", token: participant.qrToken };

                const qrUrl =
                    "https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=" +
                    encodeURIComponent(JSON.stringify(qrInfo));

                result.innerHTML = `
                    <div class="qr-card-preview">
                        <h4>Participant QR Code</h4>
                        <img src="${qrUrl}" alt="QR code for ${escapeHTML(participant.name)}" width="200" height="200">
                        <p><strong>${escapeHTML(participant.name)}</strong></p>
                        <p class="text-muted" style="font-size:13px;">${escapeHTML(participant.program || "No training program")}</p>
                        <p class="text-muted" style="font-size:11px;margin-top:8px;">
                            This QR contains a random participant token, not personal information. Right-click to save.
                        </p>
                    </div>
                `;
            }
        });

        // FILE INPUT HANDLERS (QR Image & JSON Restore)
        pageContent.addEventListener("change", async function (event) {
            if (event.target.id === "activity-type-filter") {
                activityTypeFilter = event.target.value || "all";
                renderActivityPanels();
                return;
            }

            if (event.target.id === "profile-photo-input") {
                const file = event.target.files[0];
                if (!file) return;
                if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
                    showToast("Choose a JPG, PNG, WebP, or GIF image.", "warning");
                    event.target.value = "";
                    return;
                }
                if (file.size > 10 * 1024 * 1024) {
                    showToast("Choose an image smaller than 10 MB.", "warning");
                    event.target.value = "";
                    return;
                }
                try {
                    const photo = await createOptimizedProfilePhoto(file);
                    if (await saveProfilePhoto(photo)) {
                        showToast("Profile picture updated.", "success");
                    }
                } catch (error) {
                    console.error("Unable to process profile picture:", error);
                    showToast(error.message || "This image could not be processed.", "error");
                } finally {
                    event.target.value = "";
                }
            }

            if (event.target.id === "qr-image-upload") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can record attendance.", "error");
                const file = event.target.files[0];
                if (file) {
                    scanQrImage(file);
                    event.target.value = "";
                }
            }

            if (event.target.id === "restore-backup-file") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can restore backups.", "error");
                const file = event.target.files[0];
                if (file) {
                    if (await confirmAction(
                        "Merge records from this backup into Supabase? Existing cloud records and browser storage will remain unchanged.",
                        "Merge backup into Supabase"
                    )) {
                        await restoreDataBackup(file);
                    }
                    event.target.value = "";
                }
            }
        });

        // --------------------------------------------------
        // FORM SUBMISSIONS
        // --------------------------------------------------

        pageContent.addEventListener("submit", async function (event) {
            event.preventDefault();

            // SYSTEM SETTINGS
            if (event.target.id === "settings-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can modify system settings.", "error");

                const systemName = document.getElementById("setting-system-name").value.trim();
                const systemType = document.getElementById("setting-system-type").value.trim();
                const project = document.getElementById("setting-project").value.trim();
                const version = document.getElementById("setting-version").value.trim();

                if (!systemName || !systemType || !project || !version) {
                    return showToast("Please complete all system settings fields.", "warning");
                }

                if (await saveData(STORAGE_KEYS.systemSettings, { systemName, systemType, project, version })) {
                    applyBranding();
                    showToast("System settings saved!", "success");
                    showPage("settings");
                }
                return;
            }

            // NOTIFICATION SETTINGS
            if (event.target.id === "notification-settings-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can modify notification settings.", "error");

                const email = document.getElementById("notif-email").checked;
                const sms = document.getElementById("notif-sms").checked;
                const system = document.getElementById("notif-system").checked;
                const currentSettings = loadNotificationSettings();

                if (await saveData(STORAGE_KEYS.notificationSettings, {
                    ...currentSettings,
                    email,
                    sms,
                    system
                })) {
                    showToast("Notification settings saved!", "success");
                    showPage("settings");
                }
                return;
            }

            if (event.target.id === "notification-sound-form") {
                const sound = document.getElementById("notification-sound-enabled").checked;
                const currentSettings = loadNotificationSettings();
                if (await saveData(STORAGE_KEYS.notificationSettings, {
                    ...currentSettings,
                    sound
                })) {
                    if (sound) unlockNotificationAudio();
                    showToast("Notification sound preference saved.", "success");
                    showPage("settings");
                }
                return;
            }

            // ADD AGENCY
            if (event.target.id === "agency-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can add agencies.", "error");

                const name = document.getElementById("agency-name").value.trim();
                const contactPerson = document.getElementById("agency-contact").value.trim();
                const email = document.getElementById("agency-email").value.trim().toLowerCase();
                const status = document.getElementById("agency-status").value;

                if (!name || !contactPerson || !email || !status) {
                    return showToast("Please complete all agency fields.", "warning");
                }
                if (agencies.some(a => a.name.toLowerCase() === name.toLowerCase())) {
                    return showToast("This agency is already registered.", "error");
                }

                agencies.push({ name, contactPerson, email, status });
                if (!(await saveData(STORAGE_KEYS.agencies, agencies))) {
                    agencies.pop();
                    return;
                }

                showPage("agency");
                showToast("Agency added successfully!", "success");
                return;
            }

            // ADD GOVERNANCE RECORD
            if (event.target.id === "governance-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can add governance records.", "error");

                const name = document.getElementById("governance-name").value.trim();
                const description = document.getElementById("governance-description").value.trim();
                const status = document.getElementById("governance-status").value;

                if (!name || !description || !status) {
                    return showToast("Please complete all governance record fields.", "warning");
                }
                if (governanceRecords.some(r => r.name.toLowerCase() === name.toLowerCase())) {
                    return showToast("A governance record with this name already exists.", "error");
                }

                governanceRecords.push({ name, description, status });
                if (!(await saveData(STORAGE_KEYS.governance, governanceRecords))) {
                    governanceRecords.pop();
                    return;
                }

                showPage("governance");
                showToast("Governance record added!", "success");
                return;
            }

            // ADD ASSESSMENT RECORD
            if (event.target.id === "assessment-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can add assessment records.", "error");

                const participantIndex = document.getElementById("assessment-participant").value;
                const training = document.getElementById("assessment-training").value;
                const scoreInput = document.getElementById("assessment-score").value;
                const result = document.getElementById("assessment-result").value;

                if (participantIndex === "" || !training || scoreInput === "") {
                    return showToast("Please complete all assessment fields.", "warning");
                }

                const participant = participants[Number(participantIndex)];
                if (!participant) return showToast("Please select a valid participant.", "error");

                const score = Number(scoreInput);
                if (!Number.isFinite(score) || score < 0 || score > 100) {
                    return showToast("Please enter a score from 0 to 100.", "warning");
                }

                assessments.push({
                    participant: participant.name,
                    email: participant.email || "",
                    training,
                    score,
                    result
                });

                if (!(await saveData(STORAGE_KEYS.assessments, assessments))) {
                    assessments.pop();
                    return;
                }

                showPage("assessment");
                showToast("Assessment record added!", "success");
                return;
            }

            // ADD COMPLETION RECORD
            if (event.target.id === "completion-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can add completion records.", "error");

                const participantIndex = document.getElementById("completion-participant").value;
                const training = document.getElementById("completion-training").value;
                const completionDate = document.getElementById("completion-date").value;
                const status = document.getElementById("completion-status").value;

                if (participantIndex === "" || !training || !completionDate || !status) {
                    return showToast("Please complete all completion record fields.", "warning");
                }

                const participant = participants[Number(participantIndex)];
                if (!participant) return showToast("Please select a valid participant.", "error");

                completionRecords.push({
                    participant: participant.name,
                    email: participant.email || "",
                    training,
                    completionDate,
                    status
                });

                if (!(await saveData(STORAGE_KEYS.completions, completionRecords))) {
                    completionRecords.pop();
                    return;
                }

                showPage("records");
                showToast("Completion record added!", "success");
                return;
            }

            // UPDATE USER PROFILE
            if (event.target.id === "profile-form") {
                if (!currentUser) {
                    return showToast("Please log in to update your profile.", "error");
                }
                const name = document.getElementById("profile-name").value.trim();
                const email = document.getElementById("profile-email").value.trim().toLowerCase();
                const contact = document.getElementById("profile-contact").value.trim();

                if (!name || email !== String(currentUser.email || "").toLowerCase()) {
                    return showToast("Enter a valid name. Account email changes must be completed through Supabase Authentication.", "warning");
                }
                if (!isValidContactNumber(contact)) {
                    return showToast("Enter a valid contact number using digits and common phone symbols.", "warning");
                }

                if (!await updateProfileRecord(currentUser.id, { name, contact })) return;

                showPage("profile");
                showToast("Profile updated successfully!", "success");
                return;
            }

            // ADD TRAINING PROGRAM
            if (event.target.id === "program-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage programs.", "error");

                const name = document.getElementById("program-name").value.trim();
                const description = document.getElementById("program-description").value.trim();
                const duration = document.getElementById("program-duration").value.trim();

                if (!name || !description || !duration) {
                    return showToast("Please complete all program fields.", "warning");
                }
                if (programs.some(p => p.name.toLowerCase() === name.toLowerCase())) {
                    return showToast("This training program already exists.", "error");
                }

                programs.push({ name, description, duration });
                if (!(await saveData(STORAGE_KEYS.programs, programs))) {
                    programs.pop();
                    return;
                }

                showPage("programs");
                showToast("Training program added!", "success");
                return;
            }

            // ADD TRAINING SCHEDULE
            if (event.target.id === "schedule-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can manage schedules.", "error");

                const program = document.getElementById("schedule-program").value;
                const date = document.getElementById("schedule-date").value;
                const time = document.getElementById("schedule-time").value;
                const venue = document.getElementById("schedule-venue").value.trim();

                if (!program || !date || !time || !venue) {
                    return showToast("Please complete all schedule fields.", "warning");
                }

                schedules.push({ program, date, time, venue });
                if (!(await saveData(STORAGE_KEYS.schedules, schedules))) {
                    schedules.pop();
                    return;
                }

                showPage("schedules");
                showToast("Training schedule added!", "success");
                return;
            }

            // PARTICIPANT REGISTRATION (Always starts as "Pending" until Admin approves)
            if (event.target.id === "registration-form") {
                const name = document.getElementById("participant-name").value.trim();
                const email = document.getElementById("participant-email").value.trim().toLowerCase();
                const contact = document.getElementById("participant-contact").value.trim();
                const program = document.getElementById("participant-program").value;
                const agency = document.getElementById("participant-agency").value.trim();

                if (!name || !email || !contact || !program || !agency) {
                    return showToast("Please complete all registration fields.", "warning");
                }

                if (!isValidEmail(email)) {
                    return showToast("Please enter a valid email address.", "warning");
                }

                if (!isAdmin() && email !== (currentUser?.email || "").toLowerCase()) {
                    return showToast("Please use the email address connected to your account.", "warning");
                }

                if (registrations.some(p =>
                    (p.email || "").toLowerCase() === email &&
                    p.program === program
                )) {
                    return showToast("This participant already has a registration for this program.", "error");
                }

                const newRegistration = {
                    name,
                    email,
                    contact,
                    program,
                    agency,
                    qrToken: createQrToken(),
                    status: "Pending"
                };
                registrations.push(newRegistration);
                if (!(await saveDataBatch([["registrations", registrations]]))) {
                    registrations.pop();
                    return;
                }

                showPage("registration", registrationStatusFilter);
                showToast("Registration submitted with Pending status. Awaiting Admin approval.", "success");
                return;
            }

            // ADD ANNOUNCEMENT
            if (event.target.id === "announcement-form") {
                if (!isAdmin()) return showToast("Unauthorized: Only administrators can add announcements.", "error");

                const title = document.getElementById("announcement-title").value.trim();
                const message = document.getElementById("announcement-message").value.trim();

                if (!title || !message) {
                    return showToast("Please enter an announcement title and message.", "warning");
                }

                const dateLabel = new Date().toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric"
                });

                announcements.push({
                    id: "notif-" + Date.now(),
                    title,
                    message,
                    date: dateLabel,
                    readBy: []
                });

                if (!(await saveData(STORAGE_KEYS.announcements, announcements))) {
                    announcements.pop();
                    return;
                }

                renderNotificationBell();
                showPage("announcements");
                showToast("Announcement posted!", "success");
                return;
            }
        });
    }

    updateNavigationVisibility();
    if (appContainer) appContainer.style.display = "none";
    if (authScreen) authScreen.style.display = "flex";
    showAuth("login");

    if (!supabaseClient) {
        setAuthStatus("The Supabase client could not be loaded. Check your internet connection and reload.", true);
    } else {
        window.addEventListener("focus", refreshWorkspaceFromSupabase);
        document.addEventListener("visibilitychange", function () {
            if (document.visibilityState === "visible") refreshWorkspaceFromSupabase();
        });
        supabaseClient.auth.onAuthStateChange((event, session) => {
            if (event === "TOKEN_REFRESHED" && session) {
                currentSession = session;
                return;
            }
            if (event === "PASSWORD_RECOVERY") {
                currentSession = session;
                showAuth("update-password");
                setAuthStatus("", false);
                return;
            }
            if (event === "SIGNED_OUT") {
                stopNotificationRealtime();
                stopActivityRealtime();
                profileActivityRows.clear();
                recordRowsByCollection.forEach(rows => rows.clear());
                currentUser = null;
                currentSession = null;
                notifications = [];
                renderNotificationBell();
                if (workspaceRefreshTimer) {
                    window.clearInterval(workspaceRefreshTimer);
                    workspaceRefreshTimer = null;
                }
                if (appContainer) appContainer.style.display = "none";
                if (authScreen) authScreen.style.display = "flex";
                showAuth("login");
            }
        });

        (async function restoreSupabaseSession() {
            setAuthStatus("Checking Supabase session...", true);
            try {
                const { data, error } = await supabaseClient.auth.getSession();
                if (error) throw error;
                if (data.session) {
                    if (window.location.hash.includes("type=recovery")) {
                        currentSession = data.session;
                        showAuth("update-password");
                        setAuthStatus("", false);
                    } else {
                        await loadSupabaseWorkspace(data.session);
                        openApplication(currentUser);
                    }
                } else {
                    setAuthStatus("", false);
                }
            } catch (error) {
                console.error("Unable to restore Supabase session:", error);
                await supabaseClient.auth.signOut({ scope: "local" });
                currentUser = null;
                currentSession = null;
                setAuthStatus("Could not load your Supabase account. Please sign in again.", true);
                showToast("Supabase connection failed: " + error.message, "error");
            }
        })();
    }
});