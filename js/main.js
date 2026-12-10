import { loadData, saveData, makeId } from "./storage.js";
import {
  getExpensesByCategory,
  getMetrics,
  getProductionQuantity,
  getSalesRevenue,
} from "./calculations.js";
import { fetchExchangeRate, fetchWorldBankIndicators } from "./api.js";

let data = loadData();
let activeRecordTab = "expenses";
let editingId = null;
let exchangeRate = null;
let exchangeRequestId = 0;
const currencySymbols = { NGN: "₦", USD: "$", EUR: "€", GBP: "£", GHS: "GH₵" };

const elements = {
  form: document.querySelector("#record-form"),
  formError: document.querySelector("#form-error"),
  profileForm: document.querySelector("#profile-form"),
  profileDialog: document.querySelector("#profile-dialog"),
  toast: document.querySelector("#toast"),
};

function getCurrency() {
  return data.profile?.currency || "NGN";
}

function formatMoney(amount) {
  const currency = getCurrency();
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencySymbols[currency] || currency}${Number(amount).toLocaleString("en-NG")}`;
  }
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value ?? "";
  return element.innerHTML;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => elements.toast.classList.remove("show"), 2600);
}

function setView(viewId) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));
  document.querySelectorAll("[data-view]").forEach((link) => link.classList.toggle("active", link.dataset.view === viewId));
  history.replaceState(null, "", `#${viewId}`);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderProfile() {
  const profile = data.profile;
  const context = document.querySelector("#farm-context");
  if (!profile) {
    context.textContent = "Set up your farm profile to get started.";
  } else {
    context.textContent = `Farm: ${profile.farmName} · Location: ${profile.location} · Currency: ${profile.currency}`;
  }
  document.querySelector(".profile-button span").textContent = profile?.farmName?.charAt(0).toUpperCase() || "F";
}

function renderDashboard() {
  const metrics = getMetrics(data.expenses, data.production, data.sales);
  document.querySelector("#total-expenses").textContent = formatMoney(metrics.expenses);
  document.querySelector("#total-revenue").textContent = formatMoney(metrics.revenue);
  document.querySelector("#net-profit").textContent = formatMoney(metrics.profit);
  document.querySelector("#net-profit").classList.toggle("negative", metrics.profit < 0);
  document.querySelector("#total-production").textContent = `${getProductionQuantity(data.production).toLocaleString()} units`;
  document.querySelector("#profit-revenue").textContent = formatMoney(metrics.revenue);
  document.querySelector("#profit-expenses").textContent = formatMoney(metrics.expenses);
  document.querySelector("#profit-margin").textContent = `${metrics.margin.toFixed(1)}%`;
  document.querySelector("#profit-roi").textContent = `${metrics.roi.toFixed(1)}%`;
  document.querySelector("#cost-per-unit").textContent = metrics.costPerUnit == null ? "—" : formatMoney(metrics.costPerUnit);

  const breakdown = getExpensesByCategory(data.expenses);
  const breakdownElement = document.querySelector("#expense-breakdown");
  const entries = Object.entries(breakdown).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    breakdownElement.innerHTML = '<p class="empty-state">No expenses recorded yet.</p>';
  } else {
    const largest = entries[0][1];
    breakdownElement.innerHTML = entries.map(([category, amount]) => `
      <div class="breakdown-row">
        <span>${escapeHtml(category)}</span>
        <span class="breakdown-track"><span class="breakdown-fill" style="width:${(amount / largest) * 100}%"></span></span>
        <strong>${formatMoney(amount)}</strong>
      </div>
    `).join("");
  }

  const transactions = [
    ...data.expenses.map((item) => ({ ...item, type: "Expense", date: item.date, title: item.description, amount: -Number(item.amount), icon: "↗" })),
    ...data.sales.map((item) => ({ ...item, type: "Sale", date: item.saleDate, title: item.saleProduct, amount: getSalesRevenue([item]), icon: "₦" })),
  ].sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 6);
  const recentElement = document.querySelector("#recent-transactions");
  recentElement.innerHTML = transactions.length ? transactions.map((item) => `
    <div class="transaction-row">
      <span class="transaction-icon">${item.icon}</span>
      <div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.type)} · ${escapeHtml(item.date || "No date")}</small></div>
      <strong>${item.amount < 0 ? "-" : ""}${formatMoney(Math.abs(item.amount))}</strong>
    </div>
  `).join("") : '<p class="empty-state">No transactions recorded yet.</p>';
}

function resetForm() {
  editingId = null;
  elements.form.reset();
  document.querySelector("#form-error").textContent = "";
  document.querySelector("#save-record").textContent = `Save ${activeRecordTab === "expenses" ? "expense" : activeRecordTab === "production" ? "production" : "sale"}`;
  const today = new Date().toISOString().slice(0, 10);
  elements.form.elements.date.value = today;
  elements.form.elements.saleDate.value = today;
  document.querySelector("#record-form-title").textContent = `Add ${activeRecordTab === "expenses" ? "expense" : activeRecordTab === "production" ? "production" : "sale"}`;
}

function setRecordTab(tab) {
  activeRecordTab = tab;
  document.querySelectorAll("[data-record-tab]").forEach((button) => {
    const active = button.dataset.recordTab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelector("#expense-fields").classList.toggle("hidden", tab !== "expenses");
  document.querySelector("#production-fields").classList.toggle("hidden", tab !== "production");
  document.querySelector("#sales-fields").classList.toggle("hidden", tab !== "sales");
  document.querySelector("#record-form-title").textContent = `Add ${tab === "expenses" ? "expense" : tab === "production" ? "production" : "sale"}`;
  document.querySelector("#save-record").textContent = `Save ${tab === "expenses" ? "expense" : tab === "production" ? "production" : "sale"}`;
  document.querySelector("#records-list-title").textContent = `Recorded ${tab}`;
  resetForm();
  renderRecords();
}

function renderRecords() {
  const records = data[activeRecordTab];
  const list = document.querySelector("#records-list");
  if (!records.length) {
    list.innerHTML = `<p class="empty-state">No ${activeRecordTab} recorded yet.</p>`;
    return;
  }
  list.innerHTML = records.slice().reverse().map((record) => {
    let title, detail, amount;
    if (activeRecordTab === "expenses") {
      title = record.description; detail = `${record.category} · ${record.date}`; amount = formatMoney(record.amount);
    } else if (activeRecordTab === "production") {
      title = record.product; detail = `${record.quantity} ${record.unit} · ${record.period}`; amount = `${record.quantity} ${record.unit}`;
    } else {
      title = record.saleProduct; detail = `${record.quantity} sold · ${record.saleDate}`; amount = formatMoney(record.quantity * record.unitPrice);
    }
    return `
      <div class="record-row">
        <div class="record-main"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(detail)}</small></div>
        <div class="record-actions"><strong>${escapeHtml(amount)}</strong><button class="action-button" type="button" data-edit="${record.id}" aria-label="Edit ${escapeHtml(title)}">Edit</button><button class="action-button delete" type="button" data-delete="${record.id}" aria-label="Delete ${escapeHtml(title)}">Delete</button></div>
      </div>
    `;
  }).join("");
}

function startEdit(id) {
  const record = data[activeRecordTab].find((item) => item.id === id);
  if (!record) return;
  editingId = id;
  const fields = elements.form.elements;
  if (activeRecordTab === "expenses") {
    fields.description.value = record.description;
    fields.category.value = record.category;
    fields.date.value = record.date;
    fields.amount.value = record.amount;
  } else if (activeRecordTab === "production") {
    fields.product.value = record.product;
    fields.quantity.value = record.quantity;
    fields.unit.value = record.unit;
    fields.period.value = record.period;
  } else {
    fields.saleProduct.value = record.saleProduct;
    fields.saleQuantity.value = record.quantity;
    fields.unitPrice.value = record.unitPrice;
    fields.saleDate.value = record.saleDate;
  }
  document.querySelector("#record-form-title").textContent = "Edit record";
  document.querySelector("#save-record").textContent = "Update record";
  elements.form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function deleteRecord(id) {
  data[activeRecordTab] = data[activeRecordTab].filter((record) => record.id !== id);
  saveData(data);
  renderAll();
  showToast("Record deleted.");
}

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = elements.form.elements;
  let record;
  if (activeRecordTab === "expenses") {
    const amount = Number(fields.amount.value);
    if (!fields.description.value.trim() || !fields.category.value || !fields.date.value || !(amount > 0)) {
      elements.formError.textContent = "Complete every expense field with a valid amount.";
      return;
    }
    record = { id: editingId || makeId("expense"), description: fields.description.value.trim(), category: fields.category.value, date: fields.date.value, amount };
  } else if (activeRecordTab === "production") {
    const quantity = Number(fields.quantity.value);
    if (!fields.product.value.trim() || !(quantity > 0) || !fields.period.value.trim()) {
      elements.formError.textContent = "Complete every production field with a valid quantity.";
      return;
    }
    record = { id: editingId || makeId("production"), product: fields.product.value.trim(), quantity, unit: fields.unit.value, period: fields.period.value.trim() };
  } else {
    const quantity = Number(fields.saleQuantity.value);
    const unitPrice = Number(fields.unitPrice.value);
    if (!fields.saleProduct.value.trim() || !(quantity > 0) || !(unitPrice > 0) || !fields.saleDate.value) {
      elements.formError.textContent = "Complete every sales field with valid quantities and price.";
      return;
    }
    record = { id: editingId || makeId("sale"), saleProduct: fields.saleProduct.value.trim(), quantity, unitPrice, saleDate: fields.saleDate.value };
  }
  const wasEditing = Boolean(editingId);
  if (wasEditing) {
    data[activeRecordTab] = data[activeRecordTab].map((item) => item.id === editingId ? record : item);
  } else {
    data[activeRecordTab].push(record);
  }
  saveData(data);
  resetForm();
  renderAll();
  showToast(wasEditing ? "Record updated." : "Record saved.");
});

document.querySelector("#records-list").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit]");
  const deleteButton = event.target.closest("[data-delete]");
  if (editButton) startEdit(editButton.dataset.edit);
  if (deleteButton) deleteRecord(deleteButton.dataset.delete);
});

document.querySelectorAll("[data-record-tab]").forEach((button) => {
  button.addEventListener("click", () => setRecordTab(button.dataset.recordTab));
});

document.querySelectorAll("[data-go-records]").forEach((button) => {
  button.addEventListener("click", () => setView("records"));
});

document.querySelectorAll("[data-view]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setView(link.dataset.view);
  });
});

document.querySelector("#profile-button").addEventListener("click", () => {
  const profile = data.profile;
  if (profile) {
    elements.profileForm.elements.farmName.value = profile.farmName;
    elements.profileForm.elements.location.value = profile.location;
    elements.profileForm.elements.productionType.value = profile.productionType;
    elements.profileForm.elements.currency.value = profile.currency;
  }
  elements.profileDialog.showModal();
});

document.querySelector("#close-profile").addEventListener("click", () => {
  elements.profileDialog.close();
});

elements.profileForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = elements.profileForm.elements;
  if (!fields.farmName.value.trim() || !fields.location.value.trim() || !fields.productionType.value.trim()) {
    document.querySelector("#profile-error").textContent = "Please complete all farm profile fields.";
    return;
  }
  data.profile = {
    farmName: fields.farmName.value.trim(),
    location: fields.location.value.trim(),
    productionType: fields.productionType.value.trim(),
    currency: fields.currency.value,
  };
  saveData(data);
  elements.profileDialog.close();
  renderAll();
  showToast("Farm profile saved.");
});

document.querySelector("#export-csv").addEventListener("click", () => {
  const rows = [["Type", "Date", "Description", "Category", "Quantity", "Unit", "Amount", "Currency"]];
  data.expenses.forEach((item) => rows.push(["Expense", item.date, item.description, item.category, "", "", item.amount, getCurrency()]));
  data.production.forEach((item) => rows.push(["Production", "", item.product, "", item.quantity, item.unit, "", getCurrency()]));
  data.sales.forEach((item) => rows.push(["Sale", item.saleDate, item.saleProduct, "", item.quantity, "", item.quantity * item.unitPrice, getCurrency()]));
  const csv = rows.map((row) => row.map((cell) => {
    let value = String(cell);
    // Prefix formula-like user values to prevent spreadsheet formula execution.
    if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`;
    return `"${value.replaceAll('"', '""')}"`;
  }).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "farmmargin-financial-records.csv";
  link.click();
  URL.revokeObjectURL(url);
  showToast("CSV export downloaded.");
});

async function loadExchange(currency = document.querySelector("#convert-currency").value) {
  const result = document.querySelector("#exchange-result");
  const requestId = ++exchangeRequestId;
  exchangeRate = null;
  result.innerHTML = "<p>Loading exchange reference...</p>";
  try {
    const rate = await fetchExchangeRate(currency);
    if (requestId !== exchangeRequestId) return;
    exchangeRate = rate;
    renderExchange();
  } catch (error) {
    if (requestId !== exchangeRequestId) return;
    result.innerHTML = `<p class="api-error">${escapeHtml(error.message)}. You can continue with local records.</p>`;
  }
}

function renderExchange() {
  const amount = Number(document.querySelector("#convert-amount").value) || 0;
  const result = document.querySelector("#exchange-result");
  if (!exchangeRate) return;
  const converted = amount * exchangeRate.rate;
  result.innerHTML = `
    <div class="rate-box">
      <small>1 ${exchangeRate.base} = ${exchangeRate.rate.toFixed(4)} NGN</small>
      <strong>${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 }).format(converted)} NGN</strong>
      <small>Reference rate · ${exchangeRate.date}</small>
    </div>
  `;
}

async function loadWorldBank() {
  const result = document.querySelector("#world-bank-result");
  result.innerHTML = "<p>Loading indicators...</p>";
  try {
    const indicators = await fetchWorldBankIndicators();
    result.innerHTML = indicators.map((indicator) => {
      if (indicator.error) {
        return `<div class="indicator-row"><span>${escapeHtml(indicator.label)}</span><strong class="api-error">${escapeHtml(indicator.error)}</strong></div>`;
      }
      if (indicator.value == null) return `<div class="indicator-row"><span>${escapeHtml(indicator.label)}</span><strong>Not available</strong></div>`;
      const suffix = indicator.label.includes("yield") ? " kg/ha" : "%";
      return `<div class="indicator-row"><span>${escapeHtml(indicator.label)}${indicator.year ? ` · ${indicator.year}` : ""}</span><strong>${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 1 }).format(indicator.value)}${suffix}</strong></div>`;
    }).join("");
  } catch (error) {
    result.innerHTML = `<p class="api-error">${escapeHtml(error.message)}. Try refreshing later.</p>`;
  }
}

document.querySelector("#convert-button").addEventListener("click", () => loadExchange());
document.querySelector("#convert-currency").addEventListener("change", () => loadExchange());
document.querySelector("#convert-amount").addEventListener("input", renderExchange);
document.querySelector("#refresh-api").addEventListener("click", () => {
  loadExchange();
  loadWorldBank();
});

window.addEventListener("hashchange", () => {
  const viewId = location.hash.slice(1);
  if (["dashboard", "records", "insights"].includes(viewId)) setView(viewId);
});

function renderAll() {
  renderProfile();
  renderDashboard();
  renderRecords();
}

renderAll();
setRecordTab("expenses");
const initialView = ["dashboard", "records", "insights"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "dashboard";
setView(initialView);
loadExchange();
loadWorldBank();