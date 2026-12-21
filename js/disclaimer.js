import { applyI18n, t } from "./i18n.js";
import { icon } from "./icons.js";

function setVisible(root, visible) {
  root.hidden = !visible;
  root.classList.toggle("hidden", !visible);
}

export function createDisclaimerUi({
  gateRoot,
  viewRoot,
  onAccept,
}) {
  const gateCheckbox = gateRoot.querySelector("#disclaimerAcceptInput");
  const gateContinue = gateRoot.querySelector("#disclaimerContinueBtn");

  function syncContinue() {
    gateContinue.disabled = !gateCheckbox.checked;
  }

  function openGate() {
    applyI18n(gateRoot);
    gateCheckbox.checked = false;
    syncContinue();
    setVisible(gateRoot, true);
    queueMicrotask(() => gateCheckbox.focus());
  }

  function closeGate() {
    setVisible(gateRoot, false);
  }

  function openView() {
    applyI18n(viewRoot);
    viewRoot.querySelector("[data-close-disclaimer].icon-btn").innerHTML = icon("x");
    setVisible(viewRoot, true);
  }

  function closeView() {
    setVisible(viewRoot, false);
  }

  gateCheckbox.addEventListener("change", syncContinue);

  gateContinue.addEventListener("click", async () => {
    if (!gateCheckbox.checked) return;
    gateContinue.disabled = true;
    try {
      await onAccept();
      closeGate();
    } finally {
      syncContinue();
    }
  });

  viewRoot.querySelectorAll("[data-close-disclaimer]").forEach((node) => {
    node.addEventListener("click", closeView);
  });

  return {
    openGate,
    closeGate,
    openView,
    closeView,
    refresh() {
      applyI18n(gateRoot);
      applyI18n(viewRoot);
      if (!viewRoot.hidden) {
        viewRoot.querySelector("[data-close-disclaimer].icon-btn").innerHTML = icon("x");
      }
    },
    continueLabel() {
      return t("disclaimerContinue");
    },
  };
}
