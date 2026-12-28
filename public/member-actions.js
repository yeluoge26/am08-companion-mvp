window["member-actions"] = function (ctx) {
  function bindActions() {
    document.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-action]");
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      const action = b.dataset.action,
        cid = b.dataset.id;
      try {
        if (action === "retry-reply") {
          const form = ctx.$("#message-form");
          form.dataset.retryMessageId = b.dataset.messageId;
          form.dataset.requestContent = b.dataset.content;
          form.elements.content.value = b.dataset.content;
          form.requestSubmit();
          return;
        }
        if (action === "relationship") {
          const d = await ctx.api("/api/characters/" + cid + "/relationship");
          ctx.modal("Relationship card", ctx.relationshipDetails(d.relationship));
          return;
        }
        if (action === "add-anniversary") {
          const rows = ctx.$("#anniversary-rows");
          if (ctx.$$("[data-anniversary-row]", rows).length >= 10) {
            ctx.toast("At most 10 anniversaries");
            return;
          }
          rows.insertAdjacentHTML("beforeend", ctx.anniversaryRow());
          return;
        }
        if (action === "remove-anniversary") {
          b.closest("[data-anniversary-row]").remove();
          return;
        }
        if (action === "character-memory" || action === "reload-character-memory") {
          const data = await ctx.api("/api/characters/" + cid + "/memory");
          if (ctx.$("#modal").open) ctx.$("#modal").close();
          ctx.modal("She remembers you", ctx.characterMemoryEditor(data, cid));
          return;
        }
        if (action === "remove-memory-fact") {
          const f = ctx.$("#memory-form"),
            facts = ctx.memoryFacts(f.elements.summary.value);
          facts.splice(Number(b.dataset.index), 1);
          f.elements.summary.value = facts.join("\n");
          f.requestSubmit();
          return;
        }
        if (action === "clear-memory") {
          const f = ctx.$("#memory-form");
          f.elements.summary.value = "";
          f.requestSubmit();
          return;
        }
        if (action === "menu") {
          document.body.classList.toggle(innerWidth <= 900 ? "mobile-menu" : "collapsed");
          return;
        }
        if (action === "close-modal") {
          ctx.$("#modal").close();
          return;
        }
        if (action === "retry") {
          await ctx.render();
          return;
        }
        if (action === "sort") {
          ctx.sortNames = true;
          ctx.characters.sort((a, b) => a.name.localeCompare(b.name));
          await ctx.render();
          return;
        }
        if (action === "guest-call") {
          ctx.modal(
            "视频通话",
            '<p>视频通话需登录后使用账户积分，访客的 5 次免费额度仅用于文字聊天。</p><p>通话开始前会显示价格和最长时长，并由你确认。</p><a class="btn" href="#login" data-action="close-modal">登录后继续</a>',
          );
          return;
        }
        if (action === "voice-call") {
          await ctx.prepareCalls();
          await ctx.callUI?.stop();
          await ctx.voiceUI.open(cid, b.dataset.name, b.dataset.image);
          return;
        }
        if (action === "digital-call") {
          await ctx.prepareCalls();
          await ctx.voiceUI?.stop();
          await ctx.callUI.open(cid, b.dataset.name, b.dataset.image);
          return;
        }
        if (action === "reply-feedback") {
          ctx.go("feedback/1/" + encodeURIComponent(cid));
          return;
        }
        if (action === "report-message") {
          if (!ctx.needUser()) return;
          ctx.modal(
            "Report content",
            `<p>Only the reported content will be shared with reviewers, not your full conversation.</p><label class="form-field">Reason<textarea id="report-reason" maxlength="1000"></textarea></label><button class="btn" data-action="submit-report" data-type="${b.dataset.type === "character" ? "character" : "message"}" data-id="${ctx.esc(cid)}" data-key="${ctx.key()}">Submit report</button>`,
          );
          return;
        }
        if (action === "appeal-report") {
          ctx.modal(
            "Submit appeal",
            `<label class="form-field">Appeal reason<textarea id="appeal-reason" maxlength="2000" required></textarea></label><button class="btn" data-action="submit-appeal" data-id="${ctx.esc(cid)}">Submit appeal</button>`,
          );
          return;
        }
        if (action === "submit-appeal") {
          b.disabled = true;
          try {
            await ctx.api("/api/reports/" + cid + "/appeals", {
              method: "POST",
              body: { reason: ctx.$("#appeal-reason").value },
            });
            ctx.$("#modal").close();
            await ctx.render();
            ctx.toast("Appeal submitted");
          } finally {
            b.disabled = false;
          }
          return;
        }
        if (action === "submit-report") {
          await ctx.api("/api/reports", {
            method: "POST",
            headers: { "Idempotency-Key": b.dataset.key },
            body: {
              target_type: b.dataset.type || "message",
              target_id: cid,
              reason: ctx.$("#report-reason").value,
            },
          });
          ctx.$("#modal").close();
          ctx.toast("Report submitted");
          ctx.go("moderation");
          return;
        }
        if (action === "delete-account") {
          ctx.modal(
            "Delete account",
            `<p>This permanently deletes your account, conversations, memories, characters and local order records. Any unused balance is lost. This does not issue a refund. Export your data first.</p><label class="form-field">Current password<input id="delete-password" type="password" autocomplete="current-password"></label><label class="checkline"><input id="delete-confirm" type="checkbox"><span>I understand this cannot be undone</span></label><button class="btn danger" data-action="confirm-delete-account">Delete account</button>`,
          );
          return;
        }
        if (action === "confirm-delete-account") {
          await ctx.api("/api/me", {
            method: "DELETE",
            body: { password: ctx.$("#delete-password").value, confirm: ctx.$("#delete-confirm").checked },
          });
          ctx.$("#modal").close();
          ctx.me = null;
          ctx.csrf = null;
          await ctx.refresh();
          ctx.go("register");
          ctx.toast("Account deleted");
          return;
        }
        if (action === "favorite") {
          if (!ctx.needUser()) return;
          const saved = ctx.favorites.has(cid);
          await ctx.api("/api/favorites/" + cid, { method: saved ? "DELETE" : "PUT", body: {} });
          if (saved) ctx.favorites.delete(cid);
          else ctx.favorites.add(cid);
          b.textContent = saved ? "♡" : "♥";
          ctx.toast(saved ? "Removed from collection" : "Saved to collection");
          if (ctx.route()[0] === "collection") await ctx.render();
          return;
        }
        if (action === "show-preview") {
          document.querySelector(".profile-examples")?.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if (action === "start-chat") {
          if (!ctx.me) {
            ctx.go("guest/" + cid);
            return;
          }
          const result = await ctx.api("/api/conversations", { method: "POST", body: { characterId: cid } });
          ctx.go("chat/" + result.conversation.id);
          return;
        }
        if (action === "choose-style") {
          ctx.draft.style = b.dataset.value;
          const c =
            ctx.characters.find((c) => c.style === ctx.draft.style && c.gender === ctx.draft.gender) ||
            ctx.characters.find((c) => c.style === ctx.draft.style);
          ctx.draft.image = c?.image || ctx.draft.image;
          await ctx.render();
          return;
        }
        if (action === "choose-gender") {
          ctx.draft.gender = b.dataset.value;
          const c = ctx.characters.find(
            (c) => !c.owner_id && c.style === ctx.draft.style && c.gender === ctx.draft.gender,
          );
          ctx.draft.image = c?.image || ctx.draft.image;
          await ctx.render();
          return;
        }
        if (action === "choose-image") {
          ctx.draft.image = b.dataset.value;
          ctx.$$(".portrait-options button").forEach((x) => x.classList.toggle("selected", x === b));
          return;
        }
        if (action === "wizard-back") {
          if (ctx.draft.step === 1) ctx.draft.age = Number(ctx.$("#draft-age").value);
          if (ctx.draft.step === 2) {
            ctx.draft.name = ctx.$("#draft-name").value;
            ctx.draft.description = ctx.$("#draft-description").value;
            ctx.draft.personality = ctx.$("#draft-personality").value;
          }
          ctx.draft.step--;
          await ctx.render();
          return;
        }
        if (action === "wizard-next") {
          if (ctx.draft.step === 1) {
            ctx.draft.age = Number(ctx.$("#draft-age").value);
            if (!Number.isInteger(ctx.draft.age) || ctx.draft.age < 18 || ctx.draft.age > 100)
              throw Error("Choose an age between 18 and 100");
          }
          if (ctx.draft.step === 2) {
            ctx.draft.name = ctx.$("#draft-name").value.trim();
            ctx.draft.description = ctx.$("#draft-description").value.trim();
            ctx.draft.personality = ctx.$("#draft-personality").value;
            if (!ctx.draft.name) throw Error("Give your character a name");
          }
          ctx.draft.step++;
          await ctx.render();
          return;
        }
        if (action === "save-character") {
          if (!ctx.needUser()) return;
          b.disabled = true;
          const result = await ctx.api("/api/characters", { method: "POST", body: ctx.draft });
          await ctx.refresh();
          ctx.draft.step = 0;
          ctx.go("profile/" + result.character.id);
          ctx.toast("Your character has been created");
          return;
        }
        if (action === "delete-character") {
          ctx.modal(
            "Delete character?",
            `<p>This will also delete the character’s conversations. This cannot be undone.</p><button class="btn danger" data-action="confirm-delete-character" data-id="${cid}">Delete character</button>`,
          );
          return;
        }
        if (action === "confirm-delete-character") {
          await ctx.api("/api/characters/" + cid, { method: "DELETE", body: {} });
          ctx.$("#modal").close();
          await ctx.refresh();
          ctx.go("my-ai");
          return;
        }
        if (action === "delete-chat") {
          ctx.modal(
            "Delete this conversation?",
            `<p>All messages in this conversation will be deleted.</p><button class="btn danger" data-action="confirm-delete-chat" data-id="${cid}">Delete conversation</button>`,
          );
          return;
        }
        if (action === "confirm-delete-chat") {
          await ctx.api("/api/conversations/" + cid, { method: "DELETE", body: {} });
          ctx.$("#modal").close();
          ctx.go("chat");
          return;
        }
        if (action === "interest" || action === "checkout") {
          if(b.dataset.promotion){
            await ctx.api("/api/offers",{method:"POST",body:{event:"interest",id:b.dataset.promotion}});
          }
          if(action==="interest") await window.trackShop("intent",null,b.dataset.plan);
          else window.trackShop("intent",null,b.dataset.plan)?.catch(()=>{});
        }
        if (action === "interest") {
          ctx.modal(b.dataset.title, b.dataset.summary ? '<p translate="no">'+ctx.esc(b.dataset.summary)+'</p>' : "");
          return;
        }
        if (action === "checkout") {
          if (!ctx.needUser()) return;
          const p = ctx.plans.find((p) => p.id === b.dataset.plan);
          ctx.modal(
            "Review your order",
            `<p><span translate="no">${ctx.esc(p.name)}</span> · ${ctx.money(Number(b.dataset.amount), p.currency)} total · ${p.tokens} tokens</p><div class="notice">This creates an unpaid order. No card details are collected and no payment is taken here.</div><button class="btn wide" data-action="create-order" data-promotion="${b.dataset.promotion||""}" data-amount="${b.dataset.amount}" data-plan="${p.id}" data-version="${p.version || 1}" data-key="${ctx.key()}">Create order</button>`,
          );
          return;
        }
        if (action === "create-order") {
          b.disabled = true;
          const result = await ctx.api("/api/orders", {
            method: "POST",
            headers: { "Idempotency-Key": b.dataset.key },
            body: { plan: b.dataset.plan, planVersion: Number(b.dataset.version), promotion:b.dataset.promotion||null, amount:Number(b.dataset.amount) },
          });
          ctx.$("#modal").close();
          ctx.go("wallet");
          ctx.toast(result.notice || "Order created");
          if (result.checkoutUrl)
            ctx.modal(
              "Continue to payment",
              `<p>Your order is pending. Continue to the configured payment provider.</p><a class="btn" href="${ctx.esc(result.checkoutUrl)}" rel="noopener noreferrer">Open checkout</a>`,
            );
          return;
        }
        if (action === "cancel-order") {
          await ctx.api("/api/orders/" + cid + "/cancel", { method: "POST", body: {} });
          await ctx.render();
          return;
        }
        if (action === "cancel-subscription") {
          await ctx.api("/api/subscription/cancel", { method: "POST", body: {} });
          await ctx.render();
          ctx.toast("Renewal disabled");
          return;
        }
        if (action === "logout") {
          await ctx.api("/api/auth/logout", { method: "POST", body: {} });
          await ctx.refresh();
          ctx.go("login");
          return;
        }
        if (action === "export") {
          const data = await ctx.api("/api/me/export");
          const url = URL.createObjectURL(
            new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
          );
          const a = document.createElement("a");
          a.href = url;
          a.download = "my-companion-data.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          return;
        }
      } catch (err) {
        ctx.toast(err.message);
        b.disabled = false;
      }
    });
  }
  return { bindActions };
};
