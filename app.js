const DB_NAME = "mauzo_smart_db";
const DB_VERSION = 1;
const AUTH_KEY = "mauzo_smart_auth";
const THEME_KEY = "mauzo_smart_theme";

const stores = ["products", "customers", "sales", "orders", "bills", "payments"];
const state = {
  db: null,
  products: [],
  customers: [],
  sales: [],
  orders: [],
  bills: [],
  payments: [],
};

const money = new Intl.NumberFormat("sw-TZ", {
  style: "currency",
  currency: "TZS",
  maximumFractionDigits: 0,
});

const $ = (selector) => document.querySelector(selector);

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      stores.forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: "id", autoIncrement: true });
        }
      });
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function storeRequest(storeName, mode, action) {
  return new Promise((resolve, reject) => {
    const transaction = state.db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));

    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = () => reject(transaction.error);
  });
}

const getAll = (storeName) => storeRequest(storeName, "readonly", (store) => store.getAll());
const putItem = (storeName, item) => storeRequest(storeName, "readwrite", (store) => store.put(item));
const deleteItem = (storeName, id) => storeRequest(storeName, "readwrite", (store) => store.delete(id));

function now() {
  return new Date().toISOString();
}

function asNumber(value) {
  return Number(value || 0);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getById(collection, id) {
  return collection.find((item) => item.id === Number(id));
}

function withId(id, item) {
  return id ? { ...item, id } : item;
}

function safe(html) {
  return { html };
}

async function refresh() {
  const [products, customers, sales, orders, bills, payments] = await Promise.all(stores.map(getAll));
  Object.assign(state, { products, customers, sales, orders, bills, payments });
  renderAll();
}

function renderAll() {
  renderSelects();
  renderDashboard();
  renderProducts();
  renderCustomers();
  renderSales();
  renderOrders();
  renderBills();
  renderPayments();
  updateSalePreview();
}

function renderSelects() {
  fillSelect("#saleCustomer", state.customers, "Chagua mteja", (item) => `${item.name} - ${item.location}`);
  fillSelect("#orderCustomer", state.customers, "Chagua mteja", (item) => `${item.name} - ${item.location}`);
  fillSelect("#saleProduct", state.products, "Chagua bidhaa", (item) => `${item.name} (${item.stock} stock)`);
  fillSelect("#orderProduct", state.products, "Chagua bidhaa", (item) => `${item.name} (${item.stock} stock)`);
}

function fillSelect(selector, items, placeholder, labeler) {
  const select = $(selector);
  select.innerHTML = `<option value="">${placeholder}</option>`;
  items.forEach((item) => {
    select.insertAdjacentHTML("beforeend", `<option value="${item.id}">${escapeHtml(labeler(item))}</option>`);
  });
}

function renderDashboard() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthSales = state.sales.filter((sale) => sale.createdAt.slice(0, 7) === currentMonth);
  const monthPaidBills = state.bills.filter((bill) => bill.status === "Paid" && (bill.paidAt || bill.createdAt || "").slice(0, 7) === currentMonth);
  const totalSales = monthSales.reduce((sum, sale) => sum + sale.total, 0);
  const totalProfit = monthSales.reduce((sum, sale) => sum + sale.profit, 0);
  const paidBillTotal = monthPaidBills.reduce((sum, bill) => sum + bill.amount, 0);
  const stockValue = state.products.reduce((sum, product) => sum + product.cost * product.stock, 0);
  const unpaidBills = state.bills.filter((bill) => bill.status === "Unpaid").reduce((sum, bill) => sum + bill.amount, 0);

  $("#monthSales").textContent = money.format(totalSales);
  $("#monthProfit").textContent = money.format(totalProfit);
  $("#actualProfit").textContent = money.format(totalProfit - paidBillTotal);
  $("#stockValue").textContent = money.format(stockValue);
  $("#unpaidBills").textContent = money.format(unpaidBills);

  renderTopProducts();
  renderLocationInsights();
  renderAlerts();
  renderRecommendations();
  renderCharts();
}

function renderCharts() {
  const days = getRecentDays(7);
  const salesData = days.map((day) => ({
    label: day.label,
    value: state.sales
      .filter((sale) => sale.createdAt.slice(0, 10) === day.key)
      .reduce((sum, sale) => sum + sale.total, 0),
  }));
  const profitData = days.map((day) => ({
    label: day.label,
    value: state.sales
      .filter((sale) => sale.createdAt.slice(0, 10) === day.key)
      .reduce((sum, sale) => sum + sale.profit, 0),
  }));

  renderBarChart("#salesChart", salesData, "Hakuna sales analytics bado.");
  renderBarChart("#profitChart", profitData, "Hakuna profit trends bado.");
}

function getRecentDays(count) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (count - 1 - index));
    return {
      key: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString("sw-TZ", { weekday: "short" }),
    };
  });
}

function renderBarChart(selector, data, emptyText) {
  const box = $(selector);
  const max = Math.max(...data.map((item) => item.value), 0);

  if (!max) {
    box.innerHTML = `<p class="empty">${emptyText}</p>`;
    return;
  }

  box.innerHTML = data
    .map((item) => {
      const height = Math.max((item.value / max) * 135, item.value ? 10 : 0);
      return `
        <div class="chart-bar">
          <span class="bar-fill" style="height: ${height}px"></span>
          <span class="bar-value">${escapeHtml(compactMoney(item.value))}</span>
          <span class="bar-label">${escapeHtml(item.label)}</span>
        </div>
      `;
    })
    .join("");
}

function compactMoney(value) {
  if (value >= 1000000) return `${Math.round(value / 1000000)}M`;
  if (value >= 1000) return `${Math.round(value / 1000)}K`;
  return `${value}`;
}

function renderTopProducts() {
  const totals = new Map();
  state.sales.forEach((sale) => {
    const product = getById(state.products, sale.productId);
    const name = product?.name ?? sale.productName ?? "Unknown product";
    totals.set(name, (totals.get(name) || 0) + sale.quantity);
  });

  const items = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  renderDataList("#topProducts", items, ([name, qty]) => [name, `${qty} items zimeuzwa`], "Hakuna mauzo bado.");
}

function renderLocationInsights() {
  const groups = new Map();
  state.sales.forEach((sale) => {
    const customer = getById(state.customers, sale.customerId);
    const product = getById(state.products, sale.productId);
    if (!customer || !product) return;
    const key = `${customer.location}||${product.name}`;
    groups.set(key, (groups.get(key) || 0) + sale.quantity);
  });

  const items = [...groups.entries()]
    .map(([key, qty]) => {
      const [location, product] = key.split("||");
      return { location, product, qty };
    })
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  renderDataList(
    "#locationInsights",
    items,
    (item) => [`${item.location}: ${item.product}`, `${item.qty} items zimechukuliwa na wateja wa eneo hilo`],
    "Ukiingiza mauzo na maeneo ya wateja, insights zitaonekana hapa."
  );
}

function renderAlerts() {
  const alerts = [];
  state.products
    .filter((product) => product.stock <= product.minStock)
    .forEach((product) => alerts.push([`Stock iko chini: ${product.name}`, `Zimebaki ${product.stock}. Ongeza stock mapema.`]));

  state.bills
    .filter((bill) => bill.status === "Unpaid")
    .forEach((bill) => alerts.push([`Bill haijalipwa: ${bill.name}`, `${money.format(bill.amount)} inatakiwa kulipwa ${bill.dueDate}.`]));

  renderDataList("#alertsList", alerts, (item) => item, "Hakuna alert kwa sasa.");
}

function renderRecommendations() {
  const recommendations = [];
  const bestSeller = getBestSeller();
  const bestLocation = getBestLocation();

  if (bestSeller) {
    recommendations.push([`Ongeza stock ya ${bestSeller.name}`, `Hii ndiyo bidhaa inayotoka sana kwa sasa (${bestSeller.qty} items).`]);
  }

  if (bestLocation) {
    recommendations.push([`Lenga marketing eneo la ${bestLocation.location}`, `Wateja wa eneo hili wanaonekana kununua zaidi.`]);
  }

  const unpaid = state.sales.filter((sale) => sale.status !== "Paid").length;
  if (unpaid > 0) {
    recommendations.push(["Fuatilia madeni ya wateja", `Kuna mauzo ${unpaid} ambayo hayajalipwa kikamilifu.`]);
  }

  renderDataList("#recommendationsList", recommendations, (item) => item, "Recommendations zitaongezeka kadri data inavyoongezeka.");
}

function getBestSeller() {
  const totals = new Map();
  state.sales.forEach((sale) => totals.set(sale.productName, (totals.get(sale.productName) || 0) + sale.quantity));
  const best = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? { name: best[0], qty: best[1] } : null;
}

function getBestLocation() {
  const totals = new Map();
  state.sales.forEach((sale) => {
    const customer = getById(state.customers, sale.customerId);
    if (customer) totals.set(customer.location, (totals.get(customer.location) || 0) + sale.total);
  });
  const best = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? { location: best[0], total: best[1] } : null;
}

function renderDataList(selector, items, mapper, emptyText) {
  const box = $(selector);
  if (!items.length) {
    box.innerHTML = `<p class="empty">${emptyText}</p>`;
    return;
  }

  box.innerHTML = items
    .map((item) => {
      const [title, subtitle] = mapper(item);
      return `<div class="data-item"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(subtitle)}</span></div>`;
    })
    .join("");
}

function renderProducts() {
  const term = $("#productSearch").value.toLowerCase();
  const rows = state.products.filter((item) => `${item.name} ${item.category}`.toLowerCase().includes(term));
  $("#productsTable").innerHTML = table(
    ["Product", "Category", "Cost", "Selling", "Stock", "Alert", "Actions"],
    rows.map((item) => [
      item.name,
      item.category || "-",
      money.format(item.cost),
      money.format(item.price),
      `${item.stock}`,
      stockPill(item),
      actionButtons("product", item.id),
    ]),
    "Hakuna products bado."
  );
}

function renderCustomers() {
  const term = $("#customerSearch").value.toLowerCase();
  const rows = state.customers.filter((item) => `${item.name} ${item.phone} ${item.location}`.toLowerCase().includes(term));
  $("#customersTable").innerHTML = table(
    ["Majina", "Simu", "Sehemu", "Notes", "Actions"],
    rows.map((item) => [item.name, item.phone, item.location, item.notes || "-", actionButtons("customer", item.id)]),
    "Hakuna wateja bado."
  );
}

function renderSales() {
  const term = $("#saleSearch").value.toLowerCase();
  const rows = state.sales.filter((item) => `${item.customerName} ${item.productName} ${item.paymentMethod}`.toLowerCase().includes(term));
  $("#salesTable").innerHTML = table(
    ["Date", "Mteja", "Bidhaa", "Qty", "Total", "Profit", "Payment", "Status", "Actions"],
    rows
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((item) => [
        new Date(item.createdAt).toLocaleDateString("sw-TZ"),
        item.customerName,
        item.productName,
        `${item.quantity}`,
        money.format(item.total),
        money.format(item.profit),
        item.paymentMethod,
        statusPill(item.status),
        actionButtons("sale", item.id, false),
      ]),
    "Hakuna mauzo bado."
  );
}

function renderOrders() {
  $("#ordersTable").innerHTML = table(
    ["Date", "Mteja", "Bidhaa", "Qty", "Order", "Payment", "Notes", "Actions"],
    state.orders
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((item) => [
        new Date(item.createdAt).toLocaleDateString("sw-TZ"),
        item.customerName,
        item.productName,
        `${item.quantity}`,
        statusPill(item.status),
        statusPill(item.paymentStatus || "Unpaid"),
        item.notes || "-",
        orderButtons(item),
      ]),
    "Hakuna orders bado."
  );
}

function renderBills() {
  $("#billsTable").innerHTML = table(
    ["Bill", "Amount", "Due date", "Status", "Actions"],
    state.bills.map((item) => [item.name, money.format(item.amount), item.dueDate, statusPill(item.status), billButtons(item)]),
    "Hakuna bills bado."
  );
}

function renderPayments() {
  $("#paymentsTable").innerHTML = table(
    ["Mtandao", "Lipa namba", "Jina", "Actions"],
    state.payments.map((item) => [item.network, item.number, item.owner, actionButtons("payment", item.id, false)]),
    "Hakuna lipa namba bado."
  );
}

function table(headers, rows, emptyText) {
  if (!rows.length) return `<p class="empty">${emptyText}</p>`;
  return `
    <table>
      <thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cellContent(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
  `;
}

function cellContent(cell) {
  return cell && typeof cell === "object" && "html" in cell ? cell.html : escapeHtml(cell);
}

function actionButtons(type, id, canEdit = true) {
  return safe(`
    <div class="row-actions">
      ${canEdit ? `<button type="button" data-action="edit" data-type="${type}" data-id="${id}">Edit</button>` : ""}
      <button type="button" class="danger" data-action="delete" data-type="${type}" data-id="${id}">Delete</button>
    </div>
  `);
}

function billButtons(bill) {
  const toggleText = bill.status === "Paid" ? "Mark Unpaid" : "Mark Paid";
  return safe(`
    <div class="row-actions">
      <button type="button" data-action="toggle-bill" data-type="bill" data-id="${bill.id}">${toggleText}</button>
      <button type="button" class="danger" data-action="delete" data-type="bill" data-id="${bill.id}">Delete</button>
    </div>
  `);
}

function orderButtons(order) {
  const payButton = order.paymentStatus === "Paid" || order.saleId
    ? ""
    : `<button type="button" data-action="pay-order" data-type="order" data-id="${order.id}">Mark Paid</button>`;
  return safe(`
    <div class="row-actions">
      ${payButton}
      <button type="button" class="danger" data-action="delete" data-type="order" data-id="${order.id}">Delete</button>
    </div>
  `);
}

function stockPill(product) {
  if (product.stock <= 0) return safe('<span class="pill danger">Out</span>');
  if (product.stock <= product.minStock) return safe('<span class="pill warning">Low</span>');
  return safe('<span class="pill success">Good</span>');
}

function statusPill(status) {
  const normalized = String(status).toLowerCase();
  const type = normalized.includes("paid") && normalized !== "unpaid" ? "success" : normalized.includes("pending") || normalized.includes("partial") || normalized.includes("unpaid") ? "warning" : "danger";
  return safe(`<span class="pill ${type}">${escapeHtml(status)}</span>`);
}

function updateSalePreview() {
  const quantity = asNumber($("#saleQuantity").value);
  const price = asNumber($("#salePrice").value);
  $("#salePreview").textContent = `Total: ${money.format(quantity * price)}`;
}

function clearForm(type) {
  if (type === "product") {
    $("#productForm").reset();
    $("#productId").value = "";
    $("#productMinStock").value = 5;
  }
  if (type === "customer") {
    $("#customerForm").reset();
    $("#customerId").value = "";
  }
}

async function saveProduct(event) {
  event.preventDefault();
  const id = $("#productId").value ? Number($("#productId").value) : undefined;
  const existing = getById(state.products, id);
  await putItem("products", withId(id, {
    name: $("#productName").value.trim(),
    category: $("#productCategory").value.trim(),
    cost: asNumber($("#productCost").value),
    price: asNumber($("#productPrice").value),
    stock: asNumber($("#productStock").value),
    minStock: asNumber($("#productMinStock").value),
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  }));
  clearForm("product");
  await refresh();
}

async function saveCustomer(event) {
  event.preventDefault();
  const id = $("#customerId").value ? Number($("#customerId").value) : undefined;
  const existing = getById(state.customers, id);
  await putItem("customers", withId(id, {
    name: $("#customerName").value.trim(),
    phone: $("#customerPhone").value.trim(),
    location: $("#customerLocation").value.trim(),
    notes: $("#customerNotes").value.trim(),
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  }));
  clearForm("customer");
  await refresh();
}

async function saveSale(event) {
  event.preventDefault();
  const customer = getById(state.customers, $("#saleCustomer").value);
  const product = getById(state.products, $("#saleProduct").value);
  const quantity = asNumber($("#saleQuantity").value);
  const unitPrice = asNumber($("#salePrice").value);

  if (!customer || !product) return;
  if (quantity > product.stock) {
    alert(`Stock haitoshi. ${product.name} zimebaki ${product.stock}.`);
    return;
  }

  await putItem("sales", {
    customerId: customer.id,
    customerName: customer.name,
    productId: product.id,
    productName: product.name,
    quantity,
    unitCost: product.cost,
    unitPrice,
    total: quantity * unitPrice,
    profit: quantity * (unitPrice - product.cost),
    paymentMethod: $("#salePaymentMethod").value,
    status: $("#saleStatus").value,
    createdAt: now(),
  });

  await putItem("products", { ...product, stock: product.stock - quantity, updatedAt: now() });
  $("#saleForm").reset();
  $("#saleQuantity").value = 1;
  await refresh();
}

async function saveOrder(event) {
  event.preventDefault();
  const customer = getById(state.customers, $("#orderCustomer").value);
  const product = getById(state.products, $("#orderProduct").value);
  if (!customer || !product) return;

  const paymentStatus = $("#orderPaymentStatus").value;
  const orderId = await putItem("orders", {
    customerId: customer.id,
    customerName: customer.name,
    productId: product.id,
    productName: product.name,
    quantity: asNumber($("#orderQuantity").value),
    status: $("#orderStatus").value,
    paymentStatus: paymentStatus === "Paid" ? "Unpaid" : paymentStatus,
    paymentMethod: $("#orderPaymentMethod").value,
    notes: $("#orderNotes").value.trim(),
    createdAt: now(),
  });
  $("#orderForm").reset();
  $("#orderQuantity").value = 1;

  if (paymentStatus === "Paid") {
    await refresh();
    await markOrderPaid(orderId);
    return;
  }

  await refresh();
}

async function saveBill(event) {
  event.preventDefault();
  const status = $("#billStatus").value;
  await putItem("bills", {
    name: $("#billName").value.trim(),
    amount: asNumber($("#billAmount").value),
    dueDate: $("#billDueDate").value,
    status,
    paidAt: status === "Paid" ? now() : "",
    createdAt: now(),
  });
  $("#billForm").reset();
  await refresh();
}

async function savePayment(event) {
  event.preventDefault();
  await putItem("payments", {
    network: $("#paymentNetwork").value.trim(),
    number: $("#paymentNumber").value.trim(),
    owner: $("#paymentOwner").value.trim(),
    createdAt: now(),
  });
  $("#paymentForm").reset();
  await refresh();
}

async function handleTableAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const type = button.dataset.type;
  const id = Number(button.dataset.id);
  const storeName = `${type}s`;

  if (button.dataset.action === "toggle-bill") {
    const bill = getById(state.bills, id);
    if (!bill) return;
    const status = bill.status === "Paid" ? "Unpaid" : "Paid";
    await putItem("bills", { ...bill, status, paidAt: status === "Paid" ? now() : "" });
    await refresh();
    return;
  }

  if (button.dataset.action === "pay-order") {
    await markOrderPaid(id);
    return;
  }

  if (button.dataset.action === "delete") {
    if (type === "sale") {
      const sale = getById(state.sales, id);
      const product = getById(state.products, sale?.productId);
      if (sale && product) {
        await putItem("products", { ...product, stock: product.stock + sale.quantity, updatedAt: now() });
      }
    }

    await deleteItem(storeName, id);
    await refresh();
    return;
  }

  if (type === "product") {
    const item = getById(state.products, id);
    $("#productId").value = item.id;
    $("#productName").value = item.name;
    $("#productCategory").value = item.category;
    $("#productCost").value = item.cost;
    $("#productPrice").value = item.price;
    $("#productStock").value = item.stock;
    $("#productMinStock").value = item.minStock;
  }

  if (type === "customer") {
    const item = getById(state.customers, id);
    $("#customerId").value = item.id;
    $("#customerName").value = item.name;
    $("#customerPhone").value = item.phone;
    $("#customerLocation").value = item.location;
    $("#customerNotes").value = item.notes;
  }
}

async function markOrderPaid(id) {
  const order = getById(state.orders, id);
  const product = getById(state.products, order?.productId);
  if (!order || !product) return;

  if (order.quantity > product.stock) {
    alert(`Stock haitoshi. ${product.name} zimebaki ${product.stock}.`);
    return;
  }

  const saleId = await putItem("sales", {
    customerId: order.customerId,
    customerName: order.customerName,
    productId: product.id,
    productName: product.name,
    quantity: order.quantity,
    unitCost: product.cost,
    unitPrice: product.price,
    total: order.quantity * product.price,
    profit: order.quantity * (product.price - product.cost),
    paymentMethod: order.paymentMethod || "Cash",
    status: "Paid",
    createdAt: now(),
  });

  await putItem("products", { ...product, stock: product.stock - order.quantity, updatedAt: now() });
  await putItem("orders", {
    ...order,
    status: "Delivered",
    paymentStatus: "Paid",
    paidAt: now(),
    saleId,
  });
  await refresh();
}

async function seedData() {
  if (state.products.length || state.customers.length) return;

  const oilId = await putItem("products", { name: "Mafuta ya kupikia 1L", category: "Food", cost: 4500, price: 6000, stock: 24, minStock: 6, createdAt: now(), updatedAt: now() });
  const soapId = await putItem("products", { name: "Sabuni ya unga", category: "Household", cost: 1800, price: 2500, stock: 10, minStock: 8, createdAt: now(), updatedAt: now() });
  const ashaId = await putItem("customers", { name: "Asha Juma", phone: "0712000000", location: "Mbezi", notes: "Customer wa jumla", createdAt: now(), updatedAt: now() });
  const peterId = await putItem("customers", { name: "Peter John", phone: "0755000000", location: "Kariakoo", notes: "", createdAt: now(), updatedAt: now() });
  await putItem("payments", { network: "M-Pesa", number: "123456", owner: "Mauzo Smart", createdAt: now() });

  await putItem("sales", sampleSale(ashaId, "Asha Juma", oilId, "Mafuta ya kupikia 1L", 3, 4500, 6000, 5));
  await putItem("sales", sampleSale(peterId, "Peter John", soapId, "Sabuni ya unga", 4, 1800, 2500, 3));
  await putItem("sales", sampleSale(ashaId, "Asha Juma", oilId, "Mafuta ya kupikia 1L", 2, 4500, 6000, 1));
  await refresh();
}

function sampleSale(customerId, customerName, productId, productName, quantity, unitCost, unitPrice, daysAgo) {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return {
    customerId,
    customerName,
    productId,
    productName,
    quantity,
    unitCost,
    unitPrice,
    total: quantity * unitPrice,
    profit: quantity * (unitPrice - unitCost),
    paymentMethod: "Cash",
    status: "Paid",
    createdAt: date.toISOString(),
  };
}

function setActiveTab(tabName) {
  document.querySelectorAll(".nav-tabs button, .tab-page").forEach((item) => item.classList.remove("active"));
  document.querySelector(`.nav-tabs button[data-tab="${tabName}"]`)?.classList.add("active");
  $(`#${tabName}`)?.classList.add("active");
}

function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
  $("#themeToggle").textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

function applyAuthState() {
  document.body.classList.toggle("locked", localStorage.getItem(AUTH_KEY) !== "true");
}

function bindEvents() {
  document.querySelectorAll(".nav-tabs button").forEach((button) => {
    button.addEventListener("click", () => {
      setActiveTab(button.dataset.tab);
    });
  });

  $("#loginForm").addEventListener("submit", (event) => {
    event.preventDefault();
    localStorage.setItem(AUTH_KEY, "true");
    $("#loginForm").reset();
    applyAuthState();
  });
  $("#logoutButton").addEventListener("click", () => {
    localStorage.removeItem(AUTH_KEY);
    applyAuthState();
  });
  $("#themeToggle").addEventListener("click", () => {
    const nextTheme = document.body.classList.contains("dark") ? "light" : "dark";
    localStorage.setItem(THEME_KEY, nextTheme);
    applyTheme(nextTheme);
  });
  document.querySelectorAll("[data-jump]").forEach((button) => button.addEventListener("click", () => setActiveTab(button.dataset.jump)));

  $("#productForm").addEventListener("submit", saveProduct);
  $("#customerForm").addEventListener("submit", saveCustomer);
  $("#saleForm").addEventListener("submit", saveSale);
  $("#orderForm").addEventListener("submit", saveOrder);
  $("#billForm").addEventListener("submit", saveBill);
  $("#paymentForm").addEventListener("submit", savePayment);
  $("#seedButton").addEventListener("click", seedData);

  document.querySelectorAll("[data-clear]").forEach((button) => button.addEventListener("click", () => clearForm(button.dataset.clear)));
  document.body.addEventListener("click", handleTableAction);
  ["#productSearch", "#customerSearch", "#saleSearch"].forEach((selector) => $(selector).addEventListener("input", renderAll));
  ["#saleQuantity", "#salePrice"].forEach((selector) => $(selector).addEventListener("input", updateSalePreview));
  $("#saleProduct").addEventListener("change", () => {
    const product = getById(state.products, $("#saleProduct").value);
    if (product) $("#salePrice").value = product.price;
    updateSalePreview();
  });
}

async function start() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  applyAuthState();
  state.db = await openDatabase();
  bindEvents();
  await refresh();
}

start().catch((error) => {
  document.body.innerHTML = `<main class="app"><p class="empty">Database haijafunguka: ${escapeHtml(error.message)}</p></main>`;
});
