window["member-account"] = function (ctx) {
  function auth(register) {
    return `<div class="auth panel"><a class="brand" href="#home">AM08<span> Companion</span></a><h1>${register ? "Create your account" : "Welcome back"}</h1><div class="tabs"><a href="#login" class="${!register ? "active" : ""}">Log in</a><a href="#register" class="${register ? "active" : ""}">Sign up</a></div>${ctx.STATIC ? '<div class="notice">This is an offline demo. No real account is created and no password is stored.</div>' : ""}<form id="auth-form" class="stack" data-register="${register}">${register ? '<label class="form-field">Name<input name="name" autocomplete="nickname" required maxlength="60"></label>' : ""}<label class="form-field">Email<input type="email" name="email" autocomplete="email" required></label><label class="form-field">Password<input name="password" type="password" autocomplete="${register ? "new-password" : "current-password"}" minlength="${ctx.STATIC ? "1" : "12"}" maxlength="128" required><small>${ctx.STATIC ? "Use any demo value; it will not be saved." : "At least 12 characters."}</small></label>${register ? '<label class="checkline"><input type="checkbox" name="adult" required><span>I am at least 18 and agree to the <a class="pink" href="#legal">terms and privacy notice</a>.</span></label>' : ""}<p class="form-error" role="alert"></p><button class="btn wide" type="submit">${ctx.STATIC ? "Enter offline demo" : register ? "Create account" : "Log in"}</button></form><p class="muted tiny" style="margin-top:20px">${ctx.STATIC ? "Browser-local demo data is separate from MVP accounts." : "Need account recovery? Contact the deployment operator. Email recovery is not configured in this build."}</p></div>`;
  }
  function create() {
    const styleCharacters = ctx.characters.filter(
      (c) => !c.owner_id && c.style === ctx.draft.style && c.gender === ctx.draft.gender,
    );
    return `<div class="wizard"><h1>Create my AI Character</h1><p class="subtitle">Make a character that is uniquely yours</p><div class="stepper">${[0, 1, 2, 3].map((i) => `<span class="${i <= ctx.draft.step ? "active" : ""}"></span>`).join("")}</div>${
      ctx.draft.step === 0
        ? `<div class="row" style="justify-content:center"><button class="chip ${ctx.draft.gender === "female" ? "active" : ""}" data-action="choose-gender" data-value="female">♀ Girls</button><button class="chip ${ctx.draft.gender === "male" ? "active" : ""}" data-action="choose-gender" data-value="male">♂ Guys</button><button class="chip ${ctx.draft.gender === "other" ? "active" : ""}" data-action="choose-gender" data-value="other">其他</button><button class="chip ${ctx.draft.gender === "unspecified" ? "active" : ""}" data-action="choose-gender" data-value="unspecified">未说明</button></div><div class="identity-fields"><label class="form-field">性取向<select id="draft-orientation">${ctx.orientationOptions(ctx.draft.orientation)}</select></label><small class="muted">可选择未说明，不根据性别或外貌推断。</small></div><div class="style-options">${[
            "Realistic",
            "Anime",
            "Illustration",
            "Other",
          ]
            .map((style) => {
              const c =
                ctx.characters.find((c) => c.style === style && c.gender === ctx.draft.gender) ||
                ctx.characters.find((c) => c.style === style);
              return `<button class="style-choice ${ctx.draft.style === style ? "selected" : ""}" data-action="choose-style" data-value="${style}"><img src="${ctx.image(c?.image)}" alt="${style} character style"><span>${style}</span></button>`;
            })
            .join("")}</div>`
        : ctx.draft.step === 1
          ? `<div class="panel stack"><h2>Appearance</h2><p class="muted">Choose a portrait from the local library. Image generation will be connected later.</p><div class="portrait-options">${(styleCharacters.length
              ? styleCharacters
              : ctx.characters.filter((c) => !c.owner_id)
            )
              .slice(0, 24)
              .map(
                (c) =>
                  `<button class="${ctx.draft.image === c.image ? "selected" : ""}" data-action="choose-image" data-value="${ctx.image(c.image)}" aria-label="Choose ${ctx.esc(c.name)} portrait"><img src="${ctx.image(c.image)}" alt="${ctx.esc(c.name)}"></button>`,
              )
              .join(
                "",
              )}</div><label class="form-field">Age<input type="number" id="draft-age" min="18" max="100" value="${ctx.draft.age}"></label></div>`
          : ctx.draft.step === 2
            ? `<form id="character-details" class="panel stack"><h2>Personality</h2><label class="form-field">Name<input id="draft-name" name="name" maxlength="60" required placeholder="Give your character a name" value="${ctx.esc(ctx.draft.name)}"></label><label class="form-field">Personality<select id="draft-personality">${["Friendly", "Creative", "Thoughtful", "Adventurous", "Playful", "Calm"].map((p) => `<option value="${p}" ${ctx.draft.personality === p ? "selected" : ""}>${p}</option>`).join("")}</select></label><label class="form-field">About your character<textarea id="draft-description" maxlength="1000" placeholder="Interests, background and conversation style">${ctx.esc(ctx.draft.description)}</textarea></label><div class="notice">Voice generation is not connected in this version.</div></form>`
            : `<div class="profile-layout"><img class="profile-photo" src="${ctx.image(ctx.draft.image)}" alt="Character preview"><div class="profile-details"><h2><span translate="no">${ctx.esc(ctx.draft.name)}</span></h2><div class="tags"><span class="tag">${ctx.draft.style}</span><span class="tag">${ctx.draft.age} years</span><span class="tag">性取向：${ctx.esc(ctx.orientationLabels[ctx.draft.orientation] || "未说明")}</span><span class="tag">${ctx.esc(ctx.draft.personality)}</span></div><p class="muted">${ctx.esc(ctx.draft.description || "Your new companion.")}</p><div class="notice">Your character will be private to your account. The selected portrait comes from the existing local library.</div></div></div>`
    }<div class="wizard-actions">${ctx.draft.step > 0 ? '<button class="btn secondary" data-action="wizard-back">Back</button>' : ""}<button class="btn" data-action="${ctx.draft.step === 3 ? "save-character" : "wizard-next"}">${ctx.draft.step === 3 ? "Create Character" : "Next"}</button></div></div>`;
  }
  async function tokenStore() {
    const data = ctx.STATIC ? { rules: [] } : await ctx.api("/api/pricing/actions");
    return `<h1>Token store</h1>${premium(true)}${ctx.plans.some((p) => p.kind === "tokens") ? "" : '<p class="notice">No token packs are currently on sale.</p>'}<section class="panel section"><h2>Token consumption rules</h2><p>Image generation is not connected. Digital-human calls are charged per connected second; confirm the price and maximum reservation in the call dialog.</p><div class="toolbar">${data.rules.map((r) => `<button class="btn secondary" disabled><span>${{ image: "Image generation", voice_msg: "Voice message", avatar: "Avatar generation", call_second: "Digital human / second" }[r.action]}</span> · ${r.cost} <span>Tokens</span></button>`).join("")}</div></section>`;
  }
  function premium(tokenOnly = false) {
    return `${ctx.billingMode === "unavailable" ? '<div class="notice">Payments are not configured. Free chat is available; paid subscriptions are not yet on sale.</div>' : ""}<h1>Plans and pricing</h1><p class="subtitle">Choose membership or additional tokens. Prices apply to this purchase only.</p><div class="plans">${ctx.plans
      .filter((p) => !tokenOnly || p.kind === "tokens")
      .map(
        (p) =>
          `<article class="plan ${p.recommended ? "featured" : ""}"><div class="deal">${p.kind === "tokens" ? "Token pack" : "Subscription"}${p.recommended ? " · Recommended" : ""}</div><h2 translate="no">${ctx.esc(p.name)}</h2><div class="price">${ctx.money(p.amount, p.currency)}</div><p>${p.kind === "tokens" ? "Token pack" : `${p.cycleCount || p.months} ${p.cycleUnit || "month"}`} · ${p.tokens} tokens</p><p translate="no">${ctx.esc(p.benefits || "")}</p><button class="btn wide" data-action="checkout" data-plan="${p.id}" ${ctx.billingMode === "unavailable" ? "disabled" : ""}>${ctx.billingMode === "unavailable" ? "Payment unavailable" : "Get Started"}</button></article>`,
      )
      .join(
        "",
      )}</div><p class="notice">No recurring payment is automatically collected. Token packs do not include membership.</p>`;
  }

  function orderTable(orders, admin = false) {
    return orders.length
      ? `<div class="table-wrap"><table><thead><tr><th>Order</th>${admin ? "<th>Customer</th>" : ""}<th>Plan</th><th>Total</th><th>Status</th><th>Action</th></tr></thead><tbody>${orders.map((o) => `<tr><td>${ctx.esc(o.id.slice(0, 10))}<br><span class="muted">${ctx.date(o.created)}</span></td>${admin ? `<td><span translate="no">${ctx.esc(o.email)}</span></td>` : ""}<td>${ctx.esc(o.plan)}</td><td>${ctx.money(o.amount, o.currency)}</td><td><span class="status ${ctx.esc(o.status)}">${ctx.esc(o.status)}</span></td><td>${o.status === "pending" ? `<button class="btn secondary small" data-action="${admin ? "settle-order" : "cancel-order"}" data-id="${ctx.esc(o.id)}">${admin ? "Confirm settlement" : "Cancel"}</button>` : "—"}</td></tr>`).join("")}</tbody></table></div>`
      : '<p class="muted">No orders yet.</p>';
  }
  async function wallet() {
    const [wallet, orders, account] = await Promise.all([
      ctx.api("/api/wallet"),
      ctx.api("/api/orders"),
      ctx.api("/api/me"),
    ]);
    return `<h1>Tokens & orders</h1><div class="grid-two"><div class="panel"><span class="muted">Available tokens</span><div class="price">${wallet.available ?? wallet.balance}</div><p><span>Reserved tokens</span>: ${wallet.held || 0}</p><p class="muted">Text chat uses your free trial or membership, not your token balance.</p><a href="#tokens" class="btn">Token store</a></div><div class="panel"><h2>Membership</h2><p>${account.subscription ? `${ctx.esc(account.subscription.plan)} · ${ctx.esc(account.subscription.status)}<br>Access until ${ctx.date(account.subscription.expires)}` : "No active membership"}</p>${account.subscription ? '<button class="btn secondary" data-action="cancel-subscription">Disable renewal</button>' : '<p class="muted">Pending orders do not activate membership.</p>'}</div></div><section class="section panel"><h2>Orders</h2>${orderTable(orders.orders)}</section><section class="section panel"><h2>Token history</h2>${wallet.ledger.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Change</th><th>Reason</th></tr></thead><tbody>${wallet.ledger.map((l) => `<tr><td>${ctx.date(l.created)}</td><td>${l.delta > 0 ? "+" : ""}${l.delta}</td><td>${l.reason === "Subscription allocation" ? "Subscription allocation" : `<span translate="no">${ctx.esc(l.reason)}</span>`}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">No token transactions.</p>'}</section>`;
  }
  function recovery(token) {
    return `<div class="auth panel"><h1>${token ? "Set a new password" : "Reset your password"}</h1><p class="muted">${token ? "Reset links expire after 15 minutes and can only be used once." : "Enter your account email to request a reset link."}</p><form id="recovery-form" class="stack" data-token="${ctx.esc(token || "")}">${token ? '<label class="form-field">New password<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>' : '<label class="form-field">Email<input type="email" name="email" autocomplete="email" required></label>'}<p class="form-error" role="alert"></p><button class="btn">${token ? "Reset password" : "Send reset link"}</button></form><p style="margin-top:20px"><a class="pink" href="#login">Back to login</a></p></div>`;
  }
  async function moderationPage() {
    const d = await ctx.api("/api/me/moderation");
    return `<h1>Reports and appeals</h1><p>Latest 100 reports and content decisions affecting your account. One appeal per person per report.</p>${d.reports.length ? d.reports.map((r) => `<section class="panel section"><p>${ctx.esc(r.target_type)} · <span translate="no">${ctx.esc(r.target_id.slice(0, 12))}</span> · ${ctx.date(r.created)} · <span>${r.status === "open" ? "Awaiting review" : ctx.esc(r.status)}</span></p>${r.reason ? `<p translate="no">${ctx.esc(r.reason)}</p>` : ""}<p translate="no">${ctx.esc(r.resolution || "")}</p>${r.action && r.action !== "none" ? `<p>Content action: <span>${ctx.esc(r.action)}</span> · <span>${r.active ? "active" : "Withdrawn"}</span></p>` : ""}${r.appeal ? `<h3>Your appeal</h3><p translate="no">${ctx.esc(r.appeal.reason)}</p><p>${r.appeal.status === "pending" ? "Awaiting appeal review" : ctx.esc(r.appeal.status)}</p><p translate="no">${ctx.esc(r.appeal.resolution)}</p>` : r.status !== "open" ? `<button class="btn secondary" data-action="appeal-report" data-id="${ctx.esc(r.id)}">Submit appeal</button>` : "<p>Waiting for review</p>"}</section>`).join("") : "<p>No records found</p>"}`;
  }
  async function settings() {
    ctx.ageUI ||= window.createAgeAccessUI({
      api: ctx.api,
      esc: ctx.esc,
      refresh: async () => {
        await ctx.refresh();
        await ctx.render();
      },
      toast: ctx.toast,
    });
    const agePanel = ctx.STATIC ? "" : await ctx.ageUI.member();
    const spending = ctx.STATIC ? null : await ctx.api("/api/me/settings");
    const memoryData = ctx.STATIC ? null : await ctx.api("/api/me/memory");
    return `<h1>Account settings</h1>${agePanel}<p><a class="btn secondary" href="#moderation">Reports and appeals</a></p>${spending ? ctx.spendingPanel(spending) : ""}${memoryData ? ctx.memoryPanel(memoryData) : ""}<div class="grid-two"><form id="profile-form" class="panel stack"><h2>Profile</h2><label class="form-field">Name<input name="name" maxlength="60" value="${ctx.esc(ctx.me.name)}" required></label><label class="form-field">Email<input value="${ctx.esc(ctx.me.email)}" disabled></label><p class="form-error" role="alert"></p><button class="btn">Save changes</button></form><form id="password-form" class="panel stack"><h2>Security</h2><label class="form-field">Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label><label class="form-field">New password<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="form-error" role="alert"></p><button class="btn secondary">Change password</button></form></div><section class="section panel"><h2>Your data</h2><p class="muted">Export your profile, characters, conversations, messages and billing records.</p><div class="row"><button class="btn secondary" data-action="export">Export my data</button><button class="btn danger" data-action="logout">Log out</button>${ctx.STATIC ? "" : '<button class="btn danger" data-action="delete-account">Delete account</button>'}</div></section>`;
  }
  return { auth, create, tokenStore, premium, orderTable, wallet, recovery, moderationPage, settings };
};
