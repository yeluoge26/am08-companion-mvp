window["member-chat"] = function (ctx) {
  async function chat(cid) {
    const [callCapabilities, { conversations: list }, data] = await Promise.all([
      ctx.STATIC ? { available: false } : ctx.api("/api/calls/capabilities"),
      ctx.api("/api/conversations"),
      cid ? ctx.api("/api/conversations/" + encodeURIComponent(cid)) : null,
    ]);
    return `<div class="chat-layout ${data ? "has-conversation" : ""}"><aside class="chat-list"><div class="section-heading"><h2>Chats</h2><a href="#explore/girls">New chat</a></div>${list.length ? list.map((c) => `<a class="chat-person ${c.id === cid ? "active" : ""}" href="#chat/${c.id}"><img src="${ctx.image(c.image)}" alt=""><div><strong><span translate="no">${ctx.esc(c.character_name)}</span></strong><small>Saved conversation</small></div></a>`).join("") : '<p class="muted">Your conversations will appear here.</p><a class="btn small" href="#explore/girls">Explore characters</a>'}</aside><section class="chat-window">${data ? `<header class="chat-header"><a href="#chat" class="pink" aria-label="Back to chats">‹</a><img src="${ctx.image(data.character.image)}" alt=""><div><strong><span translate="no">${ctx.esc(data.character.name)}</span></strong><small>Conversation saved locally on the server</small></div><a class="btn secondary small" href="#snippets/${ctx.esc(cid)}">收藏片段</a><button class="btn secondary small" data-action="delete-chat" data-id="${cid}">Delete</button></header>${ChatMediaUI.panel({ ...data.character, image: ctx.image(data.character.image) }, { conversationId: cid, capabilities: callCapabilities })}<details class="chat-context"><summary>Relationship &amp; memory</summary><div class="notice">${data.modelEnabled ? "AI replies use OpenAI. Recent messages, character details and enabled memory are sent to OpenAI. Successful free replies count toward your trial; members are subject to daily fair-use and service capacity limits." : "Model API is not connected. Messages are saved; no AI reply or credit charge is generated."}</div>${ctx.STATIC ? "" : `<div id="chat-access" class="notice">${accessText(data.access)}</div>`}${!ctx.STATIC && data.relationshipMemory ? `<div id="character-memory" data-character="${ctx.esc(data.character.id)}" data-name="${ctx.esc(data.character.name)}">${ctx.characterMemoryCard(data.relationshipMemory, data.character.name)}</div>` : ""}${!ctx.STATIC && data.relationship ? `<div id="relationship-card" data-character="${ctx.esc(data.character.id)}">${ctx.relationshipCard(data.relationship)}</div>` : ""}</details><div class="messages" id="messages">${data.messages.length ? data.messages.map((m) => message(m) + failureNotice(data.failures?.find((f) => f.message_id === m.id))).join("") : '<p class="chat-empty">Start your conversation.<br>Your messages will stay here.</p>'}</div><form id="message-form" data-character="${ctx.esc(data.character.id)}" class="composer" data-id="${cid}"><textarea name="content" placeholder="Write a message…" aria-label="Message" maxlength="4000" required></textarea><button class="btn" type="submit">Send</button></form>` : '<div class="chat-empty"><h2>Your conversations</h2><p>Select a character to get started.</p><a class="btn" href="#explore/girls">Explore characters</a></div>'}</section>${data ? ChatMediaUI.info({ ...data.character, image: ctx.image(data.character.image) }) : ""}</div>`;
  }
  function failureNotice(f) {
    return f
      ? `<div class="notice" role="alert"><p>${ctx.esc(f.error)}</p><button class="btn secondary small" data-action="retry-reply" data-message-id="${ctx.esc(f.message_id)}" data-content="${ctx.esc(f.content)}">Retry reply</button></div>`
      : "";
  }
  function message(m) {
    return `<div data-message-id="${ctx.esc(m.id)}" class="bubble ${m.role === "assistant" ? "assistant" : "user"}"><span translate="no">${ctx.esc(m.content)}</span><small><span translate="no" data-locale-date="${ctx.esc(m.created)}" data-date-kind="time">${new Date(m.created).toLocaleTimeString(window.CandyI18n.locale, { hour: "2-digit", minute: "2-digit" })}</span>${!ctx.STATIC && m.role === "assistant" ? `<button class="btn secondary small" data-action="report-message" data-id="${ctx.esc(m.id)}">Report content</button><button class="btn secondary small" data-action="reply-feedback" data-id="${ctx.esc(m.id)}">反馈 / Feedback</button>` : ""}</small></div>`;
  }
  async function prepareCalls() {
    await window.routeAssets?.ensure("calls", window.CandyI18n.locale);
    ctx.callUI ??= window.createDigitalHumanUI?.({
      api: ctx.api,
      esc: ctx.esc,
      onError: ctx.toast,
      onTranscript: async (content) => {
        const f = ctx.$("#message-form");
        if (!f || ctx.$("button", f).disabled) return null;
        f.elements.content.value = content;
        return await sendChat({ preventDefault() {}, currentTarget: f });
      },
    });
    ctx.voiceUI ??= window.createVoiceCallUI?.({
      api: ctx.api,
      esc: ctx.esc,
      onError: ctx.toast,
      onTranscript: async (content) => {
        const f = ctx.$("#message-form");
        if (!f || ctx.$("button", f).disabled) return null;
        f.elements.content.value = content;
        return await sendChat({ preventDefault() {}, currentTarget: f });
      },
    });
  }

  function accessText(a) {
    if (!a) return "";
    if (!a.chatEnabled) return "Companion chat is currently unavailable.";
    if (a.unlimited) return "Unlimited text chat";
    return `${a.remaining} / ${a.limit} free replies remaining`;
  }
  function betaForm() {
    return `<form id="beta-redeem" class="stack"><p>Enter an invitation code to receive membership and tokens.</p><label class="form-field">Invitation code<input name="code" required maxlength="80" autocomplete="off"></label><p class="form-error" role="alert"></p><button class="btn" type="submit">Redeem invitation</button></form>`;
  }
  function showPaywall() {
    window.trackShop("wall",ctx.$("#message-form")?.dataset.character);
    if (ctx.featureState.betaMode) {
      ctx.modal("Beta access", betaForm() + '<a class="btn secondary wide" href="#beta" data-action="close-modal">View subscription plans</a>');
      ctx.$("#modal a").addEventListener("click",()=>ctx.go("beta"));
      return;
    }
    if (!ctx.routeEnabled("premium")) {
      ctx.modal("Free trial completed", "<p>Please contact the operator for access.</p>");
      return;
    }
    ctx.modal(
      "Free trial completed",
      '<p>You have used your free replies. Subscribe for unlimited text chat. Unpaid orders do not unlock access.</p><a class="btn" href="#premium" data-action="close-modal">View subscription plans</a>',
    );
    const link = ctx.$("#modal a");
    link.addEventListener("click", () => {
      ctx.go("premium");
    });
  }
  async function sendChat(e) {
    e.preventDefault();
    const form = e.currentTarget,
      input = ctx.$("textarea", form),
      button = ctx.$("button", form),
      content = input.value.trim();
    if (!content || button.disabled) return;
    if (form.dataset.requestContent !== content) {
      delete form.dataset.requestKey;
      delete form.dataset.retryMessageId;
    }
    form.dataset.requestContent = content;
    const box = ctx.$("#messages"),
      requestKey = form.dataset.requestKey || ctx.key(),
      retryMessageId = form.dataset.retryMessageId;
    form.dataset.requestKey = requestKey;
    button.disabled = true;
    button.textContent = ctx.modelEnabled ? "Generating reply…" : "Saving…";
    const firstText = window.AM08Timing?.startReply();
    let bubble = null,
      saved = false,
      finished = false,
      lastSaved = null,
      lastAssistant = null;
    const setAccess = (a) => {
      const el = ctx.$("#chat-access");
      if (el) el.textContent = accessText(a);
    };
    const savedMessage = (m) => {
      if (!m) return;
      lastSaved = m;
      if (!saved) {
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      saved = true;
      delete form.dataset.requestKey;
      delete form.dataset.retryMessageId;
      ctx.$(".chat-empty", box)?.remove();
      if (!box.querySelector(`[data-message-id="${m.id}"]`)) {
        box.insertAdjacentHTML("beforeend", message(m));
        box.lastElementChild.dataset.messageId = m.id;
      }
    };
    const failReply = (error, m) => {
      bubble?.remove();
      bubble = null;
      const el = document.createElement("div");
      el.className = "notice";
      el.setAttribute("role", "alert");
      const label = document.createElement("p");
      label.textContent = error;
      el.append(label);
      if (m) {
        const retry = document.createElement("button");
        retry.className = "btn secondary small";
        retry.dataset.action = "retry-reply";
        retry.dataset.messageId = m.id;
        retry.dataset.content = m.content;
        retry.textContent = "Retry reply";
        el.append(retry);
      }
      box.append(el);
    };
    const handle = (type, data) => {
      if (data.relationship) ctx.updateRelationshipCard(data.relationship);
      if (type === "message") {
        savedMessage(data.message);
        setAccess(data.access);
      }
      if (type === "reply_replaced") {
        if (!bubble) {
          bubble = document.createElement("div");
          bubble.className = "bubble assistant";
          bubble.setAttribute("translate", "no");
          box.append(bubble);
        }
        bubble.textContent = data.content;
      }
      if (type === "delta") {
        if (!bubble) {
          bubble = document.createElement("div");
          bubble.className = "bubble assistant";
          bubble.setAttribute("translate", "no");
          box.append(bubble);
        }
        bubble.textContent += data.delta;
        firstText?.(data.delta);
      }
      if (type === "reply") {
        lastAssistant = data.assistantMessage || null;
        ctx.$$("[data-action=retry-reply]", box).forEach((b) => {
          if (b.dataset.messageId === lastSaved?.id) b.parentElement.remove();
        });
        bubble?.remove();
        bubble = null;
        if (data.assistantMessage) {
          box.insertAdjacentHTML("beforeend", message(data.assistantMessage));
          box.lastElementChild.dataset.messageId = data.assistantMessage.id;
          firstText?.(data.assistantMessage.content);
        }
        setAccess(data.access);
      }
      if (type === "done" || type === "error") {
        finished = true;
        savedMessage(data.message);
        if (data.replyError) failReply(data.replyError, data.message);
        if (data.memoryWarning) ctx.toast(data.memoryWarning);
        if (data.relationshipMemory) ctx.updateMemoryCard(data.relationshipMemory);
        setAccess(data.access);
      }
      box.scrollTop = box.scrollHeight;
    };
    try {
      if (ctx.STATIC) {
        const data = await ctx.api("/api/conversations/" + form.dataset.id + "/messages", {
          method: "POST",
          body: { content },
        });
        savedMessage(data.message);
        finished = true;
        return;
      }
      ctx.activeChatController = new AbortController();
      const response = await fetch("/api/conversations/" + form.dataset.id + "/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": ctx.csrf,
          "Idempotency-Key": requestKey,
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ content, ...(retryMessageId ? { retryMessageId } : {}) }),
        signal: ctx.activeChatController.signal,
      });
      if (!response.ok) {
        const data = await response.json();
        if (response.status === 402) {
          delete form.dataset.requestKey;
          showPaywall();
          return;
        }
        throw Error(data.error || "Request failed");
      }
      if (!(response.headers.get("content-type") || "").includes("text/event-stream")) {
        const data = await response.json();
        savedMessage(data.message);
        if (data.assistantMessage) handle("reply", data);
        handle(data.replyError ? "error" : "done", data);
        return data.assistantMessage || null;
      }
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let split;
        while ((split = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, split);
          buffer = buffer.slice(split + 2);
          const type = block
            .split("\n")
            .find((l) => l.startsWith("event:"))
            ?.slice(6)
            .trim();
          const raw = block
            .split("\n")
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5).trimStart())
            .join("\n");
          if (type && raw) handle(type, JSON.parse(raw));
        }
      }
      if (!finished) throw Error("Connection interrupted. Reload the conversation to check saved messages.");
    } catch (err) {
      lastAssistant = null;
      if (err.name !== "AbortError") {
        if (saved) failReply(err.message, lastSaved);
        else ctx.toast(err.message);
      }
    } finally {
      ctx.activeChatController = null;
      button.disabled = false;
      button.textContent = "Send";
      if (form.isConnected && !document.querySelector("dialog.digital-call[open]")) input.focus();
    }
    if(lastAssistant && form.isConnected) window.showOffers("chat",ctx.renderId).catch(()=>{});
    return lastAssistant;
  }

  return { chat, failureNotice, message, prepareCalls, accessText, betaForm, showPaywall, sendChat };
};
