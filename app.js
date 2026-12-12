let items = JSON.parse(localStorage.getItem("vanityItems")) || [];
let currentFilter = "all";
let spendChartInstance = null;
let statusChartInstance = null;

const itemForm = document.getElementById("itemForm");
const categorySelect = document.getElementById("category");
const beautyFields = document.getElementById("beautyFields");
const perfumeFields = document.getElementById("perfumeFields");
const itemList = document.getElementById("itemList");
const itemCount = document.getElementById("itemCount");
const filterBtns = document.querySelectorAll(".filter-btn");

const CATEGORY_MAP = {
  skincare: "保養品",
  makeup: "彩妝",
  perfume: "香水"
};

const TIME_OF_DAY_MAP = {
  all_day: "☀️🌙 全天候皆可",
  night_only: "🌙 僅限夜間使用",
  day_sunscreen: "☀️ 白天需加強防曬"
};

// 動態切換表單欄位
categorySelect.addEventListener("change", () => {
  const isPerfume = categorySelect.value === "perfume";
  beautyFields.style.display = isPerfume ? "none" : "block";
  perfumeFields.style.display = isPerfume ? "block" : "none";
});

function saveItems() {
  localStorage.setItem("vanityItems", JSON.stringify(items));
}

// 計算效期狀態（區分保養彩妝 PAO 與香水保存年限）
function getExpiryStatus(item) {
  if (item.isEmpty) {
    const repurchaseLabel = item.willRepurchase ? "💖 會回購" : "👋 不回購";
    return {
      text: `🧴 已空瓶（${repurchaseLabel}）`,
      badgeClass: "badge-blue",
      isExpiring: false
    };
  }

  const isPerfume = item.category === "perfume";
  const baseDateStr = item.openDate || (isPerfume ? item.purchaseDate : "");

  if (!baseDateStr) {
    return {
      text: `尚未開封（開封後 ${item.paoMonths} 個月內用完）`,
      badgeClass: "badge-gray",
      isExpiring: false
    };
  }

  const expiryDate = new Date(baseDateStr);
  if (isPerfume) {
    expiryDate.setFullYear(expiryDate.getFullYear() + Number(item.shelfLifeYears || 3));
  } else {
    expiryDate.setMonth(expiryDate.getMonth() + Number(item.paoMonths || 12));
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  expiryDate.setHours(0, 0, 0, 0);

  const daysLeft = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return {
      text: `已過期 ${Math.abs(daysLeft)} 天`,
      badgeClass: "badge-red",
      isExpiring: true
    };
  } else if (daysLeft <= 30) {
    return {
      text: `即將到期！剩餘 ${daysLeft} 天`,
      badgeClass: "badge-yellow",
      isExpiring: true
    };
  } else {
    return {
      text: `效期安全（剩餘 ${daysLeft} 天）`,
      badgeClass: "badge-green",
      isExpiring: false
    };
  }
}

// 更新 KPI 數據與 Chart.js 雙圖表
function updateDashboard() {
  const totalItems = items.length;
  const totalSpend = items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
  const emptyItems = items.filter((item) => item.isEmpty);
  const repurchaseCount = emptyItems.filter((item) => item.willRepurchase).length;
  const repurchaseRate =
    emptyItems.length > 0 ? Math.round((repurchaseCount / emptyItems.length) * 100) : 0;

  document.getElementById("kpiTotalItems").textContent = totalItems;
  document.getElementById("kpiTotalSpend").textContent = `NT$ ${totalSpend.toLocaleString()}`;
  document.getElementById("kpiEmptyCount").textContent = emptyItems.length;
  document.getElementById("kpiRepurchaseRate").textContent = `${repurchaseRate}%`;

  const spendByCat = { skincare: 0, makeup: 0, perfume: 0 };
  items.forEach((item) => {
    const cat = item.category || "skincare";
    spendByCat[cat] = (spendByCat[cat] || 0) + (Number(item.price) || 0);
  });

  let inUseCount = 0;
  let unopenedCount = 0;
  items.forEach((item) => {
    if (item.isEmpty) return;
    if (item.openDate || item.category === "perfume") {
      inUseCount++;
    } else {
      unopenedCount++;
    }
  });

  if (spendChartInstance) spendChartInstance.destroy();
  if (statusChartInstance) statusChartInstance.destroy();

  const spendCtx = document.getElementById("spendChart").getContext("2d");
  spendChartInstance = new Chart(spendCtx, {
    type: "doughnut",
    data: {
      labels: ["保養品", "彩妝", "香水"],
      datasets: [
        {
          data: [spendByCat.skincare, spendByCat.makeup, spendByCat.perfume],
          backgroundColor: ["#b56576", "#e56b6f", "#eaac8b"],
          borderWidth: 1
        }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "bottom" } }
    }
  });

  const statusCtx = document.getElementById("statusChart").getContext("2d");
  statusChartInstance = new Chart(statusCtx, {
    type: "bar",
    data: {
      labels: ["使用中", "未開封囤貨", "已空瓶"],
      datasets: [
        {
          label: "品項數量",
          data: [inUseCount, unopenedCount, emptyItems.length],
          backgroundColor: ["#66bb6a", "#bdbdbd", "#42a5f5"],
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1 } }
      },
      plugins: { legend: { display: false } }
    }
  });
}

// 渲染清單
function renderItems() {
  itemList.innerHTML = "";

  const filteredItems = items.filter((item) => {
    if (currentFilter === "all") return true;
    if (currentFilter === "empty") return Boolean(item.isEmpty);
    if (currentFilter === "expiring") return !item.isEmpty && getExpiryStatus(item).isExpiring;
    return item.category === currentFilter;
  });

  itemCount.textContent = filteredItems.length;

  if (filteredItems.length === 0) {
    itemList.innerHTML = `<p style="color:#888;">此分類目前沒有品項紀錄。</p>`;
  } else {
    filteredItems.forEach((item) => {
      const status = getExpiryStatus(item);
      const isPerfume = item.category === "perfume";
      const categoryLabel = CATEGORY_MAP[item.category] || "保養品";

      let detailHTML = "";
      if (isPerfume) {
        const f = item.fragrance || {};
        detailHTML = `
          <div class="perfume-notes">
            <div><strong>香系：</strong>${f.family || "未填寫"}</div>
            <div><strong>前調：</strong>${f.top || "-"}</div>
            <div><strong>中調：</strong>${f.middle || "-"}</div>
            <div><strong>後調：</strong>${f.base || "-"}</div>
          </div>
        `;
      } else {
        const timeClass =
          item.timeOfDay === "night_only"
            ? "warn-night"
            : item.timeOfDay === "day_sunscreen"
            ? "warn-sun"
            : "";
        const skinTags = (item.skinType || [])
          .map((s) => `<span class="mini-tag">${s}</span>`)
          .join("");

        detailHTML = `
          <div class="tags-wrap">
            <span class="mini-tag ${timeClass}">${TIME_OF_DAY_MAP[item.timeOfDay] || "☀️🌙 全天候皆可"}</span>
            ${skinTags}
          </div>
        `;
      }

      const emptyBtnHTML = item.isEmpty
        ? `<button class="btn-empty" onclick="toggleEmpty('${item.id}')">↩️ 恢復使用</button>`
        : `<button class="btn-empty" onclick="toggleEmpty('${item.id}')">🧴 標記空瓶</button>`;

      const card = document.createElement("div");
      card.className = `item-card ${item.isEmpty ? "is-empty" : ""}`;
      card.innerHTML = `
        <div>
          <div class="card-top-row">
            <span class="item-brand">${item.brand}</span>
            <span class="category-tag">${categoryLabel}</span>
          </div>
          <div class="item-name">${item.name}</div>
          <span class="badge ${status.badgeClass}">${status.text}</span>
          ${detailHTML}
          <div class="item-meta">
            <div>購買日：${item.purchaseDate} ｜ 開封日：${item.openDate || "未開封"}</div>
            <div>價格：NT$ ${item.price || 0}</div>
          </div>
          ${item.notes ? `<div class="item-notes">📝 ${item.notes}</div>` : ""}
        </div>
        <div class="card-actions">
          ${emptyBtnHTML}
          <button class="btn-delete" onclick="deleteItem('${item.id}')">刪除</button>
        </div>
      `;
      itemList.appendChild(card);
    });
  }

  updateDashboard();
}

// 標記空瓶並詢問回購意願
function toggleEmpty(id) {
  const target = items.find((item) => item.id === id);
  if (!target) return;

  if (!target.isEmpty) {
    const willRepurchase = confirm(`恭喜用完「${target.brand} ${target.name}」！\n請問未來會想「回購」這項產品嗎？（按「確定」為會回購，「取消」為不回購）`);
    target.isEmpty = true;
    target.willRepurchase = willRepurchase;
  } else {
    target.isEmpty = false;
    target.willRepurchase = null;
  }

  saveItems();
  renderItems();
}

// 表單送出處理
itemForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const category = categorySelect.value;
  const isPerfume = category === "perfume";

  const selectedSkins = Array.from(
    document.querySelectorAll('input[name="skinType"]:checked')
  ).map((cb) => cb.value);

  const newItem = {
    id: "item_" + Date.now(),
    category,
    brand: document.getElementById("brand").value.trim(),
    name: document.getElementById("name").value.trim(),
    price: Number(document.getElementById("price").value) || 0,
    purchaseDate: document.getElementById("purchaseDate").value,
    openDate: document.getElementById("openDate").value,
    notes: document.getElementById("notes").value.trim(),
    isEmpty: false,
    willRepurchase: null,
    paoMonths: isPerfume ? null : Number(document.getElementById("paoMonths").value),
    timeOfDay: isPerfume ? null : document.getElementById("timeOfDay").value,
    skinType: isPerfume ? null : selectedSkins,
    shelfLifeYears: isPerfume ? Number(document.getElementById("shelfLifeYears").value) : null,
    fragrance: isPerfume
      ? {
          family: document.getElementById("fragranceFamily").value.trim(),
          top: document.getElementById("topNotes").value.trim(),
          middle: document.getElementById("middleNotes").value.trim(),
          base: document.getElementById("baseNotes").value.trim()
        }
      : null
  };

  items.unshift(newItem);
  saveItems();
  renderItems();
  itemForm.reset();
  beautyFields.style.display = "block";
  perfumeFields.style.display = "none";
});

// 分類篩選按鈕
filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderItems();
  });
});

// 刪除品項
function deleteItem(id) {
  items = items.filter((item) => item.id !== id);
  saveItems();
  renderItems();
}

// 階段四：一鍵載入示範資料
function loadDemoData() {
  if (items.length > 0 && !confirm("載入示範資料將會附加在現有清單中，確定繼續嗎？")) {
    return;
  }

  const formatDate = (offsetDays) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().split("T")[0];
  };

  const demoItems = [
    {
      id: "demo_1_" + Date.now(),
      category: "skincare",
      brand: "Lancôme",
      name: "超未來肌因賦活露 (小黑瓶)",
      price: 3200,
      purchaseDate: formatDate(-40),
      openDate: formatDate(-25),
      paoMonths: 12,
      timeOfDay: "all_day",
      skinType: ["混油肌", "中性/全膚質", "冬季保濕"],
      notes: "換季穩定膚況很有感，妝前保濕不打架",
      isEmpty: false,
      willRepurchase: null,
      shelfLifeYears: null,
      fragrance: null
    },
    {
      id: "demo_2_" + Date.now(),
      category: "skincare",
      brand: "Paula's Choice 寶拉珍選",
      name: "2%水楊酸精華液",
      price: 1180,
      purchaseDate: formatDate(-360),
      openDate: formatDate(-345),
      paoMonths: 12,
      timeOfDay: "night_only",
      skinType: ["混油肌", "夏季清爽"],
      notes: "含酸類僅限夜間代謝粉刺使用，剩餘不到兩週快用完！",
      isEmpty: false,
      willRepurchase: null,
      shelfLifeYears: null,
      fragrance: null
    },
    {
      id: "demo_3_" + Date.now(),
      category: "perfume",
      brand: "Diptyque",
      name: "Tam Dao 譚道淡香精",
      price: 5200,
      purchaseDate: formatDate(-120),
      openDate: formatDate(-110),
      paoMonths: null,
      timeOfDay: null,
      skinType: null,
      shelfLifeYears: 5,
      fragrance: {
        family: "沉穩木質調",
        top: "義大利柏樹、桃金孃、玫瑰",
        middle: "邁索爾檀木、雪松",
        base: "巴西紅木、辛香料、琥珀、白麝香"
      },
      notes: "非常純粹的檀香木質調，秋冬穿毛衣噴超有安全感",
      isEmpty: false,
      willRepurchase: null
    },
    {
      id: "demo_4_" + Date.now(),
      category: "skincare",
      brand: "Kiehl's 契爾氏",
      name: "激光極淨白淡斑精華",
      price: 2400,
      purchaseDate: formatDate(-250),
      openDate: formatDate(-240),
      paoMonths: 12,
      timeOfDay: "day_sunscreen",
      skinType: ["中性/全膚質", "夏季清爽"],
      notes: "維他命C衍生物白天擦需加強防曬，已順利空瓶！",
      isEmpty: true,
      willRepurchase: true,
      shelfLifeYears: null,
      fragrance: null
    }
  ];

  items = [...demoItems, ...items];
  saveItems();
  renderItems();
}

// 階段四：匯出 JSON 備份
function exportJSON() {
  if (items.length === 0) {
    alert("目前沒有資料可以匯出喔！");
    return;
  }
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(items, null, 2));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `VanityLog_Backup_${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

// 階段四：匯入 JSON 備份
function importJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const importedData = JSON.parse(e.target.result);
      if (Array.isArray(importedData)) {
        items = importedData;
        saveItems();
        renderItems();
        alert(`成功匯入 ${items.length} 筆化妝台資料！`);
      } else {
        alert("檔案格式錯誤，請選擇正確的 VanityLog JSON 備份檔。");
      }
    } catch (err) {
      alert("JSON 解析失敗，請確認檔案是否損毀。");
    }
  };
  reader.readAsText(file);
  event.target.value = "";
}

// 頁面載入時初次渲染
renderItems();