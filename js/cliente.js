import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./cliente-config.js";

const elements = {
  status: document.querySelector("#client-status"),
  setupNotice: document.querySelector("#setup-notice"),
  loginView: document.querySelector("#login-view"),
  loginForm: document.querySelector("#login-form"),
  resetPassword: document.querySelector("#reset-password"),
  passwordResetView: document.querySelector("#password-reset-view"),
  passwordResetForm: document.querySelector("#password-reset-form"),
  adminNotice: document.querySelector("#admin-notice"),
  adminSignOut: document.querySelector("#admin-sign-out"),
  dashboard: document.querySelector("#dashboard-view"),
  dashboardGrid: document.querySelector("#client-dashboard-grid"),
  dashboardSubtitle: document.querySelector("#dashboard-subtitle"),
  accountName: document.querySelector("#account-name"),
  accountRole: document.querySelector("#account-role"),
  adminUserPanel: document.querySelector("#admin-user-panel"),
  adminClientForm: document.querySelector("#admin-client-form"),
  adminClientStatus: document.querySelector("#admin-client-status"),
  trainerOverview: document.querySelector("#trainer-overview"),
  trainerClientCount: document.querySelector("#trainer-client-count"),
  trainerAppointmentCount: document.querySelector("#trainer-appointment-count"),
  trainerActiveClientCount: document.querySelector("#trainer-active-client-count"),
  trainerMonthLabel: document.querySelector("#trainer-month-label"),
  signOut: document.querySelector("#sign-out"),
  calendarEyebrow: document.querySelector("#calendar-eyebrow"),
  calendarTitle: document.querySelector("#calendar-title"),
  month: document.querySelector("#calendar-month"),
  calendar: document.querySelector("#calendar-grid"),
  previousMonth: document.querySelector("#previous-month"),
  nextMonth: document.querySelector("#next-month"),
  agendaTitle: document.querySelector("#agenda-title"),
  appointments: document.querySelector("#appointment-list"),
  appointmentForm: document.querySelector("#appointment-form"),
  appointmentClient: document.querySelector("#appointment-client"),
  trainerInbox: document.querySelector("#trainer-inbox"),
  inboxSummary: document.querySelector("#inbox-summary"),
  inboxTotalUnread: document.querySelector("#inbox-total-unread"),
  inboxStatus: document.querySelector("#trainer-inbox-status"),
  conversationList: document.querySelector("#conversation-list"),
  chatEyebrow: document.querySelector("#chat-eyebrow"),
  chatSectionTitle: document.querySelector("#chat-section-title"),
  chatTitle: document.querySelector("#chat-title"),
  chatSubtitle: document.querySelector("#chat-subtitle"),
  chatStatus: document.querySelector("#chat-status"),
  refreshChat: document.querySelector("#refresh-chat"),
  chatEmpty: document.querySelector("#chat-empty"),
  messages: document.querySelector("#chat-messages"),
  chatForm: document.querySelector("#chat-form"),
};

const statusMessage = (message, isError = false) => {
  elements.status.textContent = message;
  elements.status.classList.toggle("is-error", isError);
};

const configured = Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
elements.setupNotice.hidden = configured;
if (!configured) {
  elements.loginForm.querySelectorAll("input, button").forEach((control) => {
    control.disabled = true;
  });
  statusMessage("El portal aún no está conectado. Completa la configuración de Supabase para habilitarlo.");
}

if (configured) {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const state = {
    session: null,
    profile: null,
    clients: [],
    inbox: [],
    selectedClientId: null,
    appointments: [],
    calendarDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    selectedDate: new Date(),
    channel: null,
    appointmentRefreshTimer: null,
    messageRefreshTimer: null,
    inboxRefreshTimer: null,
    inboxRequestId: 0,
    messageRequestId: 0,
    loadedMessageClientId: null,
    sendingMessage: false,
    resetRequired: false,
  };

  const isTrainer = () => state.profile?.role === "trainer";
  const isAdmin = () => state.profile?.role === "admin";
  const activeClientId = () => isTrainer() ? state.selectedClientId : state.profile?.id;
  const setChatStatus = (message, isError = false) => {
    elements.chatStatus.textContent = message;
    elements.chatStatus.classList.toggle("is-error", isError);
  };

  function addOption(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  }

  function displayDate(date, options = { weekday: "long", day: "numeric", month: "long" }) {
    return new Intl.DateTimeFormat("es-ES", options).format(date);
  }

  function setDashboardVisible(visible) {
    elements.loginView.hidden = visible;
    elements.passwordResetView.hidden = true;
    elements.dashboard.hidden = !visible;
    if (!visible) {
      elements.loginForm.hidden = false;
      elements.adminNotice.hidden = true;
    }
  }

  function showPasswordReset() {
    elements.loginView.hidden = true;
    elements.passwordResetView.hidden = false;
    elements.dashboard.hidden = true;
  }

  async function loadClients() {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "client")
      .order("full_name");
    if (error) throw error;

    state.clients = data;
    const previousValue = elements.appointmentClient.value;
    elements.appointmentClient.replaceChildren();
    addOption(elements.appointmentClient, "", "Selecciona un cliente");
    state.clients.forEach((client) => {
      addOption(elements.appointmentClient, client.id, client.full_name || "Cliente");
    });
    if (state.clients.some((client) => client.id === previousValue)) {
      elements.appointmentClient.value = previousValue;
    }
    renderTrainerOverview();
  }

  function displayInboxTime(value) {
    if (!value) return "";
    const date = new Date(value);
    const today = new Date();
    const isToday = date.getFullYear() === today.getFullYear()
      && date.getMonth() === today.getMonth()
      && date.getDate() === today.getDate();
    return isToday
      ? displayDate(date, { hour: "2-digit", minute: "2-digit" })
      : displayDate(date, { day: "numeric", month: "short" });
  }

  function renderInbox() {
    elements.conversationList.replaceChildren();
    const unreadTotal = state.inbox.reduce((total, conversation) => total + Number(conversation.unread_count || 0), 0);
    elements.inboxTotalUnread.hidden = unreadTotal === 0;
    elements.inboxTotalUnread.textContent = String(unreadTotal);
    elements.inboxSummary.textContent = `${state.clients.length} ${state.clients.length === 1 ? "cliente" : "clientes"}`;

    if (state.inbox.length === 0) {
      const empty = document.createElement("li");
      empty.className = "conversation-list-empty";
      empty.textContent = state.clients.length ? "No hay clientes en la bandeja." : "Aún no hay clientes.";
      elements.conversationList.append(empty);
      return;
    }

    state.inbox.forEach((conversation) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.className = "conversation-item";
      button.type = "button";
      button.setAttribute("aria-current", String(conversation.client_id === state.selectedClientId));

      const heading = document.createElement("span");
      heading.className = "conversation-item-heading";
      const name = document.createElement("strong");
      name.textContent = conversation.client_name || "Cliente";
      heading.append(name);
      if (conversation.last_message_at) {
        const time = document.createElement("time");
        time.dateTime = conversation.last_message_at;
        time.textContent = displayInboxTime(conversation.last_message_at);
        heading.append(time);
      }

      const preview = document.createElement("span");
      preview.className = "conversation-preview";
      preview.textContent = conversation.last_message || "Inicia una conversación";
      button.append(heading, preview);

      if (conversation.last_sender_id === conversation.client_id) {
        const pending = document.createElement("span");
        pending.className = "conversation-pending";
        pending.textContent = "Pendiente de respuesta";
        button.append(pending);
      }
      const unreadCount = Number(conversation.unread_count || 0);
      if (unreadCount > 0) {
        const badge = document.createElement("span");
        badge.className = "conversation-unread";
        badge.textContent = String(unreadCount);
        badge.setAttribute("aria-label", `${unreadCount} mensajes sin leer`);
        button.append(badge);
      }

      button.addEventListener("click", () => {
        state.selectedClientId = conversation.client_id;
        renderInbox();
        loadMessages().catch((error) => setChatStatus(`No se pudo abrir la conversación: ${error.message}`, true));
      });
      item.append(button);
      elements.conversationList.append(item);
    });
  }

  async function loadTrainerInbox() {
    const requestId = ++state.inboxRequestId;
    elements.inboxStatus.textContent = "Cargando conversaciones…";
    elements.inboxStatus.classList.remove("is-error");
    const { data, error } = await supabase.rpc("trainer_conversation_inbox");
    if (requestId !== state.inboxRequestId) return;
    if (error) {
      elements.inboxStatus.textContent = `No se pudo cargar la bandeja: ${error.message}`;
      elements.inboxStatus.classList.add("is-error");
      return;
    }

    state.inbox = data;
    elements.inboxStatus.textContent = "";
    renderInbox();
  }

  function renderTrainerOverview() {
    if (!isTrainer()) return;
    const activeClients = new Set(state.appointments.map((appointment) => appointment.client_id));
    elements.trainerClientCount.textContent = String(state.clients.length);
    elements.trainerAppointmentCount.textContent = String(state.appointments.length);
    elements.trainerActiveClientCount.textContent = String(activeClients.size);
    elements.trainerMonthLabel.textContent = displayDate(state.calendarDate, { month: "long", year: "numeric" });
  }

  function renderCalendar() {
    const year = state.calendarDate.getFullYear();
    const month = state.calendarDate.getMonth();
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
    elements.month.textContent = displayDate(state.calendarDate, { month: "long", year: "numeric" });
    elements.calendar.replaceChildren();

    for (let index = 0; index < cellCount; index += 1) {
      const dayNumber = index - firstWeekday + 1;
      if (dayNumber < 1 || dayNumber > daysInMonth) {
        const emptyCell = document.createElement("span");
        emptyCell.className = "calendar-day is-empty";
        emptyCell.setAttribute("aria-hidden", "true");
        elements.calendar.append(emptyCell);
        continue;
      }

      const date = new Date(year, month, dayNumber);
      const dayAppointments = state.appointments.filter((appointment) => {
        const startsAt = new Date(appointment.starts_at);
        return startsAt.getFullYear() === year
          && startsAt.getMonth() === month
          && startsAt.getDate() === dayNumber;
      });
      const button = document.createElement("button");
      button.className = "calendar-day";
      button.type = "button";
      button.textContent = String(dayNumber);
      button.setAttribute("aria-label", `${displayDate(date)}${dayAppointments.length ? `, ${dayAppointments.length} citas` : ""}`);
      button.setAttribute("aria-pressed", String(
        date.getFullYear() === state.selectedDate.getFullYear()
        && date.getMonth() === state.selectedDate.getMonth()
        && date.getDate() === state.selectedDate.getDate(),
      ));
      if (dayAppointments.length) {
        button.classList.add("has-appointments");
        const marker = document.createElement("span");
        marker.className = "calendar-day-marker";
        marker.setAttribute("aria-hidden", "true");
        button.append(marker);
      }
      button.addEventListener("click", () => {
        state.selectedDate = date;
        renderCalendar();
        renderAgenda();
      });
      elements.calendar.append(button);
    }

    renderAgenda();
  }

  function renderAgenda() {
    const selected = state.selectedDate;
    elements.agendaTitle.textContent = `Citas · ${displayDate(selected)}`;
    elements.appointments.replaceChildren();
    const dayAppointments = state.appointments.filter((appointment) => {
      const startsAt = new Date(appointment.starts_at);
      return startsAt.getFullYear() === selected.getFullYear()
        && startsAt.getMonth() === selected.getMonth()
        && startsAt.getDate() === selected.getDate();
    });

    if (dayAppointments.length === 0) {
      const empty = document.createElement("li");
      empty.className = "client-empty-state";
      empty.textContent = "No hay citas programadas para este día.";
      elements.appointments.append(empty);
      return;
    }

    dayAppointments.forEach((appointment) => {
      const item = document.createElement("li");
      item.className = "appointment-item";
      const time = document.createElement("time");
      time.dateTime = appointment.starts_at;
      time.textContent = displayDate(new Date(appointment.starts_at), { hour: "2-digit", minute: "2-digit" });
      const details = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = appointment.title;
      details.append(title);
      if (isTrainer()) {
        const client = state.clients.find((entry) => entry.id === appointment.client_id);
        const clientName = document.createElement("small");
        clientName.textContent = client?.full_name || "Cliente";
        details.append(clientName);
      }
      if (appointment.notes) {
        const notes = document.createElement("p");
        notes.textContent = appointment.notes;
        details.append(notes);
      }
      item.append(time, details);
      elements.appointments.append(item);
    });
  }

  async function loadAppointments() {
    const start = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth(), 1);
    const end = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + 1, 1);
    let query = supabase
      .from("appointments")
      .select("id, client_id, title, starts_at, ends_at, notes")
      .gte("starts_at", start.toISOString())
      .lt("starts_at", end.toISOString())
      .order("starts_at");
    if (!isTrainer()) query = query.eq("client_id", state.profile.id);
    const { data, error } = await query;
    if (error) throw error;
    state.appointments = data;
    renderTrainerOverview();
    renderCalendar();
  }

  async function loadMessages() {
    const clientId = activeClientId();
    elements.chatForm.hidden = !clientId;
    if (!clientId) {
      state.messageRequestId += 1;
      state.loadedMessageClientId = null;
      elements.messages.replaceChildren();
      elements.chatEmpty.hidden = false;
      elements.chatEmpty.textContent = "Selecciona un cliente para abrir la conversación.";
      elements.chatTitle.textContent = "Elige una conversación";
      elements.chatSubtitle.textContent = "Selecciona un cliente para ver sus mensajes.";
      elements.chatForm.elements.content.disabled = true;
      elements.chatForm.querySelector('button[type="submit"]').disabled = true;
      elements.refreshChat.disabled = false;
      setChatStatus("");
      return;
    }

    const requestId = ++state.messageRequestId;
    const conversationChanged = state.loadedMessageClientId !== clientId;
    const canSend = !conversationChanged && !state.sendingMessage;
    const submitButton = elements.chatForm.querySelector('button[type="submit"]');
    const messageInput = elements.chatForm.elements.content;
    messageInput.disabled = !canSend;
    submitButton.disabled = !canSend;
    elements.refreshChat.disabled = true;
    if (conversationChanged) {
      elements.messages.replaceChildren();
      elements.chatEmpty.hidden = true;
    }

    const selectedClient = state.clients.find((client) => client.id === clientId);
    elements.chatTitle.textContent = isTrainer() ? selectedClient?.full_name || "Cliente" : "Entrenador";
    elements.chatSubtitle.textContent = isTrainer()
      ? "Conversación privada con este cliente"
      : "Tu conversación privada con el entrenador";
    setChatStatus("Cargando mensajes…");

    const { data, error } = await supabase
      .from("messages")
      .select("id, client_id, sender_id, content, created_at, trainer_read_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (requestId !== state.messageRequestId || clientId !== activeClientId()) return;
    if (error) {
      setChatStatus(`No se pudieron cargar los mensajes: ${error.message}`, true);
      elements.chatForm.elements.content.disabled = state.loadedMessageClientId !== clientId;
      submitButton.disabled = state.loadedMessageClientId !== clientId || state.sendingMessage;
      elements.refreshChat.disabled = false;
      return;
    }

    const wasAtBottom = elements.messages.scrollHeight
      - elements.messages.scrollTop
      - elements.messages.clientHeight < 60;
    data.reverse();
    const messageItems = data.map((message) => {
      const item = document.createElement("li");
      item.className = `chat-message${message.sender_id === state.session.user.id ? " is-own-message" : ""}`;
      const sender = document.createElement("strong");
      sender.textContent = message.sender_id === state.session.user.id
        ? "Tú"
        : isTrainer() ? selectedClient?.full_name || "Cliente" : "Entrenador";
      const content = document.createElement("p");
      content.textContent = message.content;
      const time = document.createElement("time");
      time.dateTime = message.created_at;
      time.textContent = displayDate(new Date(message.created_at), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      item.append(sender, content, time);
      return item;
    });
    elements.messages.replaceChildren(...messageItems);
    state.loadedMessageClientId = clientId;
    messageInput.disabled = state.sendingMessage;
    submitButton.disabled = state.sendingMessage;
    elements.refreshChat.disabled = false;
    elements.chatEmpty.hidden = data.length > 0;
    elements.chatEmpty.textContent = isTrainer()
      ? "Aún no hay mensajes. Puedes iniciar la conversación."
      : "Aún no hay mensajes. Puedes empezar la conversación aquí.";
    setChatStatus("");
    if (wasAtBottom) elements.messages.scrollTop = elements.messages.scrollHeight;

    if (isTrainer()) {
      const { error: readError } = await supabase
        .from("messages")
        .update({ trainer_read_at: new Date().toISOString() })
        .eq("client_id", clientId)
        .eq("sender_id", clientId)
        .is("trainer_read_at", null);
      if (readError) {
        setChatStatus(`No se pudieron marcar como leídos: ${readError.message}`, true);
      } else {
        await loadTrainerInbox();
      }
    }
  }

  function subscribeToUpdates() {
    if (state.channel) void supabase.removeChannel(state.channel);
    const channel = supabase.channel(`portal-${state.profile.id}`);
    channel.on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "appointments",
    }, () => {
      clearTimeout(state.appointmentRefreshTimer);
      state.appointmentRefreshTimer = setTimeout(() => {
        loadAppointments().catch((error) => statusMessage(`No se pudieron actualizar las citas: ${error.message}`, true));
      }, 100);
    });
    channel.on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "messages",
    }, (payload) => {
      const messageClientId = payload.new?.client_id;
      if (!messageClientId) return;
      if (isTrainer()) {
        clearTimeout(state.inboxRefreshTimer);
        state.inboxRefreshTimer = setTimeout(() => {
          loadTrainerInbox();
        }, 100);
      }
      if (messageClientId === activeClientId()) {
        clearTimeout(state.messageRefreshTimer);
        state.messageRefreshTimer = setTimeout(() => {
          loadMessages().catch((error) => setChatStatus(`No se pudo actualizar el chat: ${error.message}`, true));
        }, 100);
      }
    });
    state.channel = channel.subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        statusMessage("No se pudo conectar al chat en tiempo real. Comprueba la configuración de Realtime en Supabase.", true);
      }
    });
  }

  async function renderSession(session) {
    const userChanged = session?.user?.id !== state.session?.user?.id;
    if (userChanged) {
      state.selectedClientId = null;
      state.inbox = [];
      state.loadedMessageClientId = null;
    }
    state.session = session;
    clearTimeout(state.appointmentRefreshTimer);
    clearTimeout(state.messageRefreshTimer);
    clearTimeout(state.inboxRefreshTimer);
    state.messageRequestId += 1;
    if (state.resetRequired) {
      showPasswordReset();
      return;
    }
    state.profile = null;
    if (state.channel) {
      await supabase.removeChannel(state.channel);
      state.channel = null;
    }
    if (!session) {
      document.querySelector(".client-page").classList.remove("is-trainer");
      elements.dashboard.classList.remove("is-trainer");
      elements.trainerOverview.hidden = true;
      setDashboardVisible(false);
      return;
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", session.user.id)
      .single();
    if (error) {
      statusMessage(`No se pudo cargar tu perfil: ${error.message}`, true);
      setDashboardVisible(false);
      return;
    }
    if (!["client", "trainer", "admin"].includes(profile.role)) {
      statusMessage("Esta cuenta no tiene acceso al portal.");
      document.querySelector(".client-page").classList.remove("is-trainer");
      elements.dashboard.classList.remove("is-trainer");
      elements.trainerOverview.hidden = true;
      setDashboardVisible(false);
      elements.loginForm.hidden = true;
      elements.adminNotice.hidden = false;
      return;
    }

    state.profile = profile;
    const trainer = isTrainer();
    const admin = isAdmin();
    elements.accountName.textContent = profile.full_name || session.user.email || "!";
    elements.accountRole.textContent = trainer ? "Panel del entrenador" : admin ? "Panel de administración" : "Tu espacio MK Fit";
    elements.dashboardSubtitle.textContent = trainer
      ? "Gestiona clientes, citas y conversaciones desde un solo lugar."
      : admin ? "Crea y gestiona las cuentas de acceso de tus clientes."
        : "Consulta tus próximas sesiones y habla con tu entrenador.";
    elements.dashboard.classList.toggle("is-trainer", trainer);
    elements.trainerOverview.hidden = !trainer;
    elements.adminUserPanel.hidden = !admin;
    elements.dashboardGrid.hidden = admin;
    elements.adminClientStatus.textContent = "";
    elements.adminClientStatus.classList.remove("is-error");
    elements.calendarEyebrow.textContent = trainer ? "Agenda del equipo" : "Planificación";
    elements.calendarTitle.textContent = trainer ? "Citas de clientes" : "Tus citas";
    elements.chatEyebrow.textContent = trainer ? "Comunicación con clientes" : "Seguimiento personal";
    elements.chatSectionTitle.textContent = trainer ? "Bandeja de entrada" : "Habla con tu entrenador";
    elements.chatTitle.textContent = trainer ? "Elige una conversación" : "Entrenador";
    elements.chatSubtitle.textContent = trainer
      ? "Selecciona un cliente para ver sus mensajes."
      : "Tu conversación privada con el entrenador";
    elements.appointmentForm.hidden = !trainer;
    elements.trainerInbox.hidden = !trainer;
    document.querySelector(".client-page").classList.toggle("is-trainer", trainer);
    setDashboardVisible(true);
    statusMessage("");

    try {
      if (isTrainer()) await loadClients();
      if (!admin) {
        await loadAppointments();
        if (isTrainer()) await loadTrainerInbox();
        await loadMessages();
        subscribeToUpdates();
      }
    } catch (loadError) {
      statusMessage(`No se pudo cargar el área de cliente: ${loadError.message}`, true);
    }
  }

  elements.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!elements.loginForm.reportValidity()) return;
    const formData = new FormData(elements.loginForm);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(formData.get("email")).trim(),
      password: String(formData.get("password")),
    });
    if (error) {
      statusMessage(`No se pudo iniciar sesión: ${error.message}`, true);
      return;
    }
    elements.loginForm.reset();
    statusMessage("Sesión iniciada.");
  });

  elements.resetPassword.addEventListener("click", async () => {
    const email = String(new FormData(elements.loginForm).get("email") || "").trim();
    if (!email) {
      statusMessage("Escribe tu correo electrónico y vuelve a solicitar el enlace.", true);
      elements.loginForm.elements.email.focus();
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: new URL("index.html", window.location.href).href,
    });
    if (error) {
      statusMessage(`No se pudo enviar el enlace: ${error.message}`, true);
      return;
    }
    statusMessage("Si la cuenta existe, recibirás un correo para restablecer la contraseña.");
  });

  elements.adminClientForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!elements.adminClientForm.reportValidity()) return;

    const formData = new FormData(elements.adminClientForm);
    const fullName = String(formData.get("full_name")).trim();
    const email = String(formData.get("email")).trim().toLowerCase();
    const password = String(formData.get("password"));
    const submitButton = elements.adminClientForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    elements.adminClientStatus.textContent = "Creando cuenta…";
    elements.adminClientStatus.classList.remove("is-error");

    try {
      const { error } = await supabase.functions.invoke("admin-create-client", {
        body: { full_name: fullName, email, password },
      });
      if (error) {
        let message = error.message;
        if (error.context instanceof Response) {
          try {
            const details = await error.context.clone().json();
            if (typeof details.error === "string") message = details.error;
          } catch {
            message = error.message;
          }
        }
        throw new Error(message);
      }
      elements.adminClientForm.reset();
      elements.adminClientStatus.textContent = `Cuenta creada para ${email}. Comparte la contraseña inicial de forma segura.`;
    } catch (error) {
      elements.adminClientStatus.textContent = `No se pudo crear la cuenta: ${error.message}`;
      elements.adminClientStatus.classList.add("is-error");
    } finally {
      submitButton.disabled = false;
    }
  });

  elements.passwordResetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!elements.passwordResetForm.reportValidity()) return;
    const formData = new FormData(elements.passwordResetForm);
    const password = String(formData.get("password"));
    if (password !== formData.get("confirmation")) {
      statusMessage("Las contraseñas no coinciden.", true);
      elements.passwordResetForm.elements.confirmation.focus();
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      statusMessage(`No se pudo actualizar la contraseña: ${error.message}`, true);
      return;
    }
    elements.passwordResetForm.reset();
    state.resetRequired = false;
    statusMessage("Contraseña actualizada.");
    try {
      await renderSession(state.session);
    } catch (error) {
      statusMessage(`La contraseña se actualizó, pero no se pudo abrir el portal: ${error.message}`, true);
    }
  });

  elements.signOut.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) statusMessage(`No se pudo cerrar sesión: ${error.message}`, true);
    else statusMessage("Sesión cerrada.");
  });

  elements.adminSignOut.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) statusMessage(`No se pudo cerrar sesión: ${error.message}`, true);
    else statusMessage("Sesión cerrada.");
  });

  elements.previousMonth.addEventListener("click", async () => {
    state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() - 1, 1);
    state.selectedDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth(), 1);
    try {
      await loadAppointments();
    } catch (error) {
      statusMessage(`No se pudieron cargar las citas: ${error.message}`, true);
    }
  });

  elements.nextMonth.addEventListener("click", async () => {
    state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + 1, 1);
    state.selectedDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth(), 1);
    try {
      await loadAppointments();
    } catch (error) {
      statusMessage(`No se pudieron cargar las citas: ${error.message}`, true);
    }
  });

  elements.refreshChat.addEventListener("click", async () => {
    elements.refreshChat.disabled = true;
    try {
      if (isTrainer()) await loadTrainerInbox();
      await loadMessages();
    } catch (error) {
      setChatStatus(`No se pudo actualizar el chat: ${error.message}`, true);
    } finally {
      elements.refreshChat.disabled = false;
    }
  });

  elements.appointmentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!elements.appointmentForm.reportValidity()) return;
    const formData = new FormData(elements.appointmentForm);
    const startsAt = new Date(String(formData.get("starts_at")));
    const endsAt = new Date(String(formData.get("ends_at")));
    if (endsAt <= startsAt) {
      statusMessage("La hora de fin debe ser posterior a la hora de inicio.", true);
      elements.appointmentForm.elements.ends_at.focus();
      return;
    }

    const { error } = await supabase.from("appointments").insert({
      client_id: formData.get("client_id"),
      title: String(formData.get("title")).trim(),
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      notes: String(formData.get("notes") || "").trim() || null,
    });
    if (error) {
      statusMessage(`No se pudo guardar la cita: ${error.message}`, true);
      return;
    }

    state.calendarDate = new Date(startsAt.getFullYear(), startsAt.getMonth(), 1);
    state.selectedDate = new Date(startsAt.getFullYear(), startsAt.getMonth(), startsAt.getDate());
    elements.appointmentForm.reset();
    try {
      await loadAppointments();
      statusMessage("Cita añadida al calendario.");
    } catch (error) {
      statusMessage(`La cita se guardó, pero no se pudo actualizar el calendario: ${error.message}`, true);
    }
  });

  elements.chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!elements.chatForm.reportValidity()) return;
    const formData = new FormData(elements.chatForm);
    const content = String(formData.get("content")).trim();
    const clientId = activeClientId();
    if (!content) {
      statusMessage("Escribe un mensaje antes de enviarlo.", true);
      return;
    }
    if (!clientId) {
      statusMessage("Selecciona un cliente para enviar el mensaje.", true);
      return;
    }
    if (state.loadedMessageClientId !== clientId || state.sendingMessage) {
      setChatStatus("Espera a que termine de cargar la conversación antes de enviar.", true);
      return;
    }

    state.sendingMessage = true;
    const submitButton = elements.chatForm.querySelector('button[type="submit"]');
    elements.chatForm.elements.content.disabled = true;
    submitButton.disabled = true;
    setChatStatus("Enviando mensaje…");
    try {
      const { error } = await supabase.from("messages").insert({
        client_id: clientId,
        sender_id: state.session.user.id,
        content,
      });
      if (error) {
        setChatStatus(`No se pudo enviar el mensaje: ${error.message}`, true);
        return;
      }
      elements.chatForm.reset();
      await loadMessages();
      if (!elements.chatStatus.classList.contains("is-error")) {
        setChatStatus("Mensaje enviado.");
      }
    } catch (loadError) {
      setChatStatus(`No se pudo enviar o actualizar el chat: ${loadError.message}`, true);
    } finally {
      state.sendingMessage = false;
      const sameConversation = activeClientId() === clientId
        && state.loadedMessageClientId === clientId;
      elements.chatForm.elements.content.disabled = !sameConversation;
      submitButton.disabled = !sameConversation;
    }
  });

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) {
      statusMessage(`No se pudo comprobar la sesión: ${error.message}`, true);
      return;
    }
    return renderSession(data.session);
  }).catch((error) => {
    statusMessage(`No se pudo iniciar el portal: ${error.message}`, true);
  });

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      state.resetRequired = true;
      state.session = session;
      showPasswordReset();
      return;
    }
    window.setTimeout(() => {
      renderSession(session).catch((error) => {
        statusMessage(`No se pudo actualizar la sesión: ${error.message}`, true);
      });
    }, 0);
  });
}
