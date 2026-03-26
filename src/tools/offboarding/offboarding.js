/**
 * 員工離職申請工具
 * 四步驟表單：選擇單位 → 填寫基本資料 → 回收項目 + 信箱處理 → 完成（PDF 下載）
 */

// 共用快取：與 new-hire.js 共享，避免重複下載
// 若 new-hire.js 已載入，直接複用其快取；否則自行建立
if (!window._sharedPdfCache) {
  window._sharedPdfCache = { fontkitLoaded: false, fontBytes: null, pinyinLoaded: false };
}

async function _obEnsureFontkit() {
  const c = window._sharedPdfCache;
  if (c.fontkitLoaded) return;
  if (document.querySelector('script[src*="fontkit"]')) { c.fontkitLoaded = true; return; }
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js';
    s.onload = () => { c.fontkitLoaded = true; resolve(); };
    s.onerror = () => reject(new Error('fontkit 載入失敗'));
    document.body.appendChild(s);
  });
}

async function _obFetchFont() {
  const c = window._sharedPdfCache;
  if (c.fontBytes) return c.fontBytes;
  const res = await fetch('https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/Sans/SubsetOTF/TC/NotoSansTC-Regular.otf');
  if (!res.ok) throw new Error('字型下載失敗 (' + res.status + ')');
  c.fontBytes = await res.arrayBuffer();
  return c.fontBytes;
}


const OffboardingTool = {
  template: `<div class="offboarding-tool" v-cloak>
    <!-- 步驟指示器 -->
    <div class="step-indicator">
      <div v-for="s in 4" :key="s" class="step-dot" :class="{ active: currentStep === s, done: currentStep > s }">
        <span class="dot-num">{{ currentStep > s ? '✓' : s }}</span>
        <span class="dot-label">{{ ['選擇單位', '基本資料', '回收項目', '完成'][s - 1] }}</span>
      </div>
    </div>

    <!-- Step 1: 選擇單位 -->
    <section class="step-section" v-if="currentStep === 1">
      <h2 class="section-title">請選擇所屬單位</h2>
      <div class="dept-grid">
        <div v-for="dept in departments" :key="dept.name"
             class="dept-card" :class="{ active: selectedDept === dept.name }"
             @click="selectDept(dept.name)">
          <span class="dept-icon">{{ dept.icon }}</span>
          <span class="dept-name">{{ dept.name }}</span>
        </div>
      </div>
      <div v-if="selectedDept === '其他'" class="custom-dept-wrap">
        <input class="input" v-model="customDept" placeholder="請輸入單位名稱" @keydown.enter="goStep2IfValid">
      </div>
      <div class="step-actions">
        <button class="btn btn-primary" :disabled="!canGoStep2" @click="currentStep = 2">下一步</button>
      </div>
    </section>

    <!-- Step 2: 填寫基本資料 -->
    <section class="step-section" v-if="currentStep === 2">
      <h2 class="section-title">填寫基本資料</h2>
      <div class="form-group">
        <label class="form-label">中文名稱 <span class="required">*</span></label>
        <p class="field-desc">離職員工的全名</p>
        <input class="input" v-model.trim="chineseName" placeholder="吳政賢">
        <p class="field-error" v-if="errors.chineseName">{{ errors.chineseName }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">英文名稱 <span class="required">*</span></label>
        <p class="field-desc">公司信箱及各系統帳號名稱</p>
        <input class="input" v-model.trim="englishName" placeholder="oa" @input="onEnglishInput">
        <p class="field-error" v-if="errors.englishName">{{ errors.englishName }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">最後在職日期 <span class="required">*</span></label>
        <p class="field-desc">最後一天上班的日期</p>
        <input class="input" type="date" v-model="leaveDate" :min="todayDate">
        <p class="field-error" v-if="errors.leaveDate">{{ errors.leaveDate }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">手機號碼</label>
        <p class="field-desc">用於後續聯繫</p>
        <input class="input" type="tel" v-model.trim="phone" placeholder="0987654321">
        <p class="field-error" v-if="errors.phone">{{ errors.phone }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">私人信箱</label>
        <p class="field-desc">離職後的聯繫信箱</p>
        <input class="input" type="email" v-model.trim="personalEmail" placeholder="oa.wu@gmail.com">
        <p class="field-error" v-if="errors.personalEmail">{{ errors.personalEmail }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">業務交接人 <span class="required">*</span></label>
        <p class="field-desc">負責接手工作的同事姓名</p>
        <input class="input" v-model.trim="handoverPerson" placeholder="王小明">
        <p class="field-error" v-if="errors.handoverPerson">{{ errors.handoverPerson }}</p>
      </div>
      <div class="step-actions">
        <button class="btn btn-secondary" @click="currentStep = 1">上一步</button>
        <button class="btn btn-primary" @click="validateAndGoStep3">下一步</button>
      </div>
    </section>

    <!-- Step 3: 回收項目 + 信箱處理 -->
    <section class="step-section" v-if="currentStep === 3">
      <h2 class="section-title">回收項目</h2>
      <div class="account-list">

        <!-- 1. 公司信箱 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.companyEmail"> 公司信箱 — 停用/刪除</label>
          <div v-if="accounts.companyEmail" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">信箱地址</label>
              <input class="input" type="email" v-model.trim="accountIds.companyEmail" placeholder="oa@i3fresh.tw">
            </div>
          </div>
        </div>

        <!-- 2. 愛上新鮮後台 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.webedit"> 愛上新鮮後台 (webedit) — 停用</label>
          <div v-if="accounts.webedit" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">帳號</label>
              <input class="input" v-model.trim="accountIds.webedit" placeholder="帳號名稱">
            </div>
          </div>
        </div>

        <!-- 3. O2C 內部帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.o2cInternal"> O2C 內部帳號 — 停用</label>
          <div v-if="accounts.o2cInternal" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">帳號</label>
              <input class="input" v-model.trim="accountIds.o2cInternal" placeholder="帳號名稱">
            </div>
          </div>
        </div>

        <!-- 4. 員工購物後台 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.o2cExternal"> 員工購物後台 (O2C 外部帳號) — 停用</label>
          <div v-if="accounts.o2cExternal" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">帳號</label>
              <input class="input" v-model.trim="accountIds.o2cExternal" placeholder="帳號名稱">
            </div>
          </div>
        </div>

        <!-- 5. CMS 帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.cms"> CMS 帳號 — 停用</label>
          <div v-if="accounts.cms" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">帳號</label>
              <input class="input" v-model.trim="accountIds.cms" placeholder="帳號名稱">
            </div>
          </div>
        </div>

        <!-- 6. Barcode 帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.barcode"> Barcode 帳號 — 停用</label>
          <div v-if="accounts.barcode" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">帳號</label>
              <input class="input" v-model.trim="accountIds.barcode" placeholder="帳號名稱">
            </div>
          </div>
        </div>

        <!-- 7. 特殊軟體 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.specialSoftware"> 特殊軟體 — 回收授權</label>
          <div v-if="accounts.specialSoftware" class="sub-options">
            <div class="tag-input-wrap">
              <div class="tags-row" v-if="softwareTags.length">
                <span v-for="(tag, i) in softwareTags" :key="i" class="tag">
                  {{ tag }} <span class="tag-remove" @click="removeSoftwareTag(i)">&times;</span>
                </span>
              </div>
              <div class="input-with-btn">
                <input class="input tag-input" v-model="newSoftwareTag" placeholder="輸入需回收的軟體名稱" @keydown.enter.prevent="addSoftwareTag">
                <button class="btn btn-secondary btn-sm" :disabled="!newSoftwareTag.trim()" @click="addSoftwareTag">新增</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 8. VPN 帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.vpn"> VPN 帳號 — 停用</label>
          <div v-if="accounts.vpn" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">帳號</label>
              <input class="input" v-model.trim="accountIds.vpn" placeholder="帳號名稱">
            </div>
          </div>
        </div>

        <!-- 9. 工作名片 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.businessCard"> 工作名片 — 回收</label>
        </div>

        <!-- 10. 其他系統 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.otherSystems"> 其他系統</label>
          <div v-if="accounts.otherSystems" class="sub-options">
            <div class="tag-input-wrap">
              <div class="tags-row" v-if="otherSystemTags.length">
                <span v-for="(tag, i) in otherSystemTags" :key="i" class="tag">
                  {{ tag }} <span class="tag-remove" @click="removeOtherSystemTag(i)">&times;</span>
                </span>
              </div>
              <div class="input-with-btn">
                <input class="input tag-input" v-model="newOtherSystemTag" placeholder="輸入系統名稱" @keydown.enter.prevent="addOtherSystemTag">
                <button class="btn btn-secondary btn-sm" :disabled="!newOtherSystemTag.trim()" @click="addOtherSystemTag">新增</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 信箱轉移處理（僅勾選公司信箱時顯示） -->
      <template v-if="accounts.companyEmail">
      <h2 class="section-title email-transfer-title">信箱轉移處理</h2>
      <div class="email-transfer-block">
        <div class="transfer-options">
          <label class="radio-label"><input type="radio" v-model="emailTransfer" value="transfer"> 轉移</label>
          <label class="radio-label"><input type="radio" v-model="emailTransfer" value="no-transfer"> 不轉移</label>
        </div>

        <!-- 轉移目標 -->
        <div v-if="emailTransfer === 'transfer'" class="sub-options">
          <div class="form-group compact">
            <label class="form-label">轉移目標信箱 <span class="required">*</span></label>
            <input class="input" type="email" v-model.trim="transferTarget" placeholder="someone@i3fresh.tw">
          </div>
        </div>

        <!-- 不轉移 → 後續動作 -->
        <div v-if="emailTransfer === 'no-transfer'" class="sub-options">
          <div class="transfer-sub-options">
            <label class="radio-label"><input type="radio" v-model="noTransferAction" value="delete"> 直接刪除</label>
            <label class="radio-label"><input type="radio" v-model="noTransferAction" value="other"> 其他</label>
          </div>
          <div v-if="noTransferAction === 'other'" class="form-group compact" style="margin-top: 12px;">
            <label class="form-label">說明</label>
            <input class="input" v-model.trim="noTransferNote" placeholder="請填寫說明">
          </div>
        </div>
      </div>
      </template>

      <div v-if="errors.step3" class="field-error step3-error" style="white-space: pre-line; margin-bottom: 12px;">{{ errors.step3 }}</div>

      <div class="step-actions">
        <button class="btn btn-secondary" @click="currentStep = 2">上一步</button>
        <button class="btn btn-primary" :disabled="pdfGenerating" @click="generatePdf">
          <template v-if="pdfGenerating"><span class="loading-spinner small"></span> 產生中...</template>
          <template v-else>產生 PDF 下載</template>
        </button>
      </div>
    </section>

    <!-- Step 4: 完成 -->
    <section class="step-section" v-if="currentStep === 4">
      <div class="done-card">
        <div class="done-icon">✅</div>
        <h2 class="done-title">離職申請表已產生</h2>
        <p class="done-desc">PDF 檔案已下載至您的裝置</p>
      </div>

      <div class="summary-card">
        <h3 class="summary-heading">申請摘要</h3>
        <div class="summary-row"><span class="summary-label">所屬單位</span><span>{{ finalDept }}</span></div>
        <div class="summary-row"><span class="summary-label">中文姓名</span><span>{{ chineseName }}</span></div>
        <div class="summary-row"><span class="summary-label">英文名稱</span><span>{{ englishName }}</span></div>
        <div class="summary-row"><span class="summary-label">最後在職日</span><span>{{ leaveDate }}</span></div>
        <div class="summary-row" v-if="phone"><span class="summary-label">手機號碼</span><span>{{ phone }}</span></div>
        <div class="summary-row" v-if="personalEmail"><span class="summary-label">私人信箱</span><span>{{ personalEmail }}</span></div>
        <div class="summary-row"><span class="summary-label">業務交接人</span><span>{{ handoverPerson }}</span></div>
        <div class="summary-row"><span class="summary-label">回收項目</span><span>{{ checkedItemsText }}</span></div>
        <div class="summary-row" v-if="accounts.companyEmail"><span class="summary-label">信箱處理</span><span>{{ emailTransferSummary }}</span></div>
      </div>

      <div class="reminder-card">
        <div class="reminder-icon">📨</div>
        <h3 class="reminder-title">後續步驟</h3>
        <ol class="reminder-list">
          <li>請將下載的 <strong>PDF 離職申請表以 Email 附件</strong>寄送給 IT 資訊部門及 HR 人資部門</li>
          <li>IT 將依申請表回收相關帳號與權限</li>
        </ol>
      </div>

      <div class="step-actions">
        <button class="btn btn-secondary" @click="currentStep = 3">上一步</button>
        <button class="btn btn-primary" @click="resetForm">建立新的申請</button>
      </div>
    </section>
  </div>`,

  setup() {
    const { ref, reactive, computed } = Vue;

    const currentStep = ref(1);

    // === Step 1: 單位 ===
    const departments = [
      { name: '行銷', icon: '📣' },
      { name: '丞德', icon: '🏭' },
      { name: '資訊', icon: '💻' },
      { name: '會計', icon: '🧮' },
      { name: '客服', icon: '🎧' },
      { name: '營業', icon: '💼' },
      { name: '採購', icon: '🛒' },
      { name: '代營運', icon: '🤝' },
      { name: '其他', icon: '📝' }
    ];
    const selectedDept = ref('');
    const customDept = ref('');

    function selectDept(name) {
      selectedDept.value = name;
      if (name !== '其他') customDept.value = '';
    }

    const finalDept = computed(() => selectedDept.value === '其他' ? customDept.value.trim() : selectedDept.value);
    const canGoStep2 = computed(() => !!finalDept.value);

    function goStep2IfValid() {
      if (canGoStep2.value) currentStep.value = 2;
    }

    // === Step 2: 基本資料 ===
    const todayDate = new Date().toISOString().slice(0, 10);
    const chineseName = ref('');
    const englishName = ref('');
    const leaveDate = ref('');
    const phone = ref('');
    const personalEmail = ref('');
    const handoverPerson = ref('');
    const errors = reactive({ chineseName: '', englishName: '', leaveDate: '', phone: '', personalEmail: '', handoverPerson: '', step3: '' });

    function onEnglishInput() {
      englishName.value = englishName.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    function validateStep2() {
      let valid = true;
      errors.chineseName = '';
      errors.englishName = '';
      errors.leaveDate = '';
      errors.phone = '';
      errors.personalEmail = '';
      errors.handoverPerson = '';

      if (!chineseName.value) { errors.chineseName = '請輸入中文名稱'; valid = false; }
      if (!englishName.value) { errors.englishName = '請輸入英文名稱'; valid = false; }
      else if (!/^[a-z][a-z0-9]*$/.test(englishName.value)) { errors.englishName = '只允許小寫英文及數字，且以英文開頭'; valid = false; }
      if (!leaveDate.value) { errors.leaveDate = '請選擇最後在職日期'; valid = false; }
      else if (leaveDate.value < todayDate) { errors.leaveDate = '不可選擇過去的日期'; valid = false; }

      if (phone.value && !/^09\d{8}$/.test(phone.value)) { errors.phone = '手機格式：09 開頭共 10 碼'; valid = false; }
      if (personalEmail.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail.value)) { errors.personalEmail = '信箱格式不正確'; valid = false; }
      if (!handoverPerson.value) { errors.handoverPerson = '請輸入業務交接人'; valid = false; }

      return valid;
    }

    function validateAndGoStep3() {
      if (validateStep2()) {
        errors.step3 = '';
        currentStep.value = 3;
      }
    }

    // === Step 3: 回收項目 ===
    const accounts = reactive({
      companyEmail: false,
      webedit: false,
      o2cInternal: false,
      o2cExternal: false,
      cms: false,
      barcode: false,
      specialSoftware: false,
      vpn: false,
      businessCard: false,
      otherSystems: false
    });

    const accountIds = reactive({
      companyEmail: '',
      webedit: '',
      o2cInternal: '',
      o2cExternal: '',
      cms: '',
      barcode: '',
      vpn: ''
    });

    const softwareTags = ref([]);
    const newSoftwareTag = ref('');

    function addSoftwareTag() {
      const tag = newSoftwareTag.value.trim();
      if (tag && !softwareTags.value.includes(tag)) {
        softwareTags.value.push(tag);
      }
      newSoftwareTag.value = '';
    }

    function removeSoftwareTag(index) {
      softwareTags.value.splice(index, 1);
    }

    const otherSystemTags = ref([]);
    const newOtherSystemTag = ref('');

    function addOtherSystemTag() {
      const tag = newOtherSystemTag.value.trim();
      if (tag && !otherSystemTags.value.includes(tag)) {
        otherSystemTags.value.push(tag);
      }
      newOtherSystemTag.value = '';
    }

    function removeOtherSystemTag(index) {
      otherSystemTags.value.splice(index, 1);
    }

    // === 信箱轉移 ===
    const emailTransfer = ref('');
    const transferTarget = ref('');
    const noTransferAction = ref('');
    const noTransferNote = ref('');

    // === PDF 產生 ===
    const pdfGenerating = ref(false);

    async function generatePdf() {
      // === Step 3 驗證 ===
      errors.step3 = '';
      const msgs = [];

      // 勾選的系統必須填帳號
      const needAccountId = ['companyEmail', 'webedit', 'o2cInternal', 'o2cExternal', 'cms', 'barcode', 'vpn'];
      for (const key of needAccountId) {
        if (accounts[key] && !accountIds[key]) {
          const labels = { companyEmail: '公司信箱', webedit: '愛上新鮮後台', o2cInternal: 'O2C 內部帳號', o2cExternal: '員工購物後台', cms: 'CMS 帳號', barcode: 'Barcode 帳號', vpn: 'VPN 帳號' };
          msgs.push('請填寫「' + labels[key] + '」的帳號');
        }
      }
      if (accounts.specialSoftware && !softwareTags.value.length) {
        msgs.push('請新增至少一項需回收的特殊軟體');
      }
      if (accounts.otherSystems && !otherSystemTags.value.length) {
        msgs.push('請新增至少一項其他系統');
      }

      // 信箱轉移驗證（僅勾選公司信箱時）
      if (accounts.companyEmail) {
        if (!emailTransfer.value) {
          msgs.push('請選擇信箱轉移處理方式');
        } else if (emailTransfer.value === 'transfer') {
          if (!transferTarget.value) { msgs.push('請輸入轉移目標信箱'); }
          else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(transferTarget.value)) { msgs.push('轉移目標信箱格式不正確'); }
        } else if (emailTransfer.value === 'no-transfer') {
          if (!noTransferAction.value) { msgs.push('請選擇不轉移的後續動作'); }
          else if (noTransferAction.value === 'other' && !noTransferNote.value) { msgs.push('請填寫不轉移的其他說明'); }
        }
      }

      if (msgs.length) {
        errors.step3 = msgs.join('\n');
        return;
      }

      pdfGenerating.value = true;
      try {
        await _obEnsureFontkit();
        const fontBytes = await _obFetchFont();

        const { PDFDocument, rgb } = PDFLib;
        const pdfDoc = await PDFDocument.create();
        pdfDoc.registerFontkit(fontkit);

        const font = await pdfDoc.embedFont(fontBytes);
        const page = pdfDoc.addPage([595.28, 841.89]); // A4

        const margin = 50;
        let y = 841.89 - margin;
        const black = rgb(0, 0, 0);
        const gray = rgb(0.4, 0.4, 0.4);
        const lineColor = rgb(0.8, 0.8, 0.8);

        function drawText(text, x, yPos, size, color) {
          page.drawText(text, { x, y: yPos, size, font, color: color || black });
        }

        function drawLine(yPos) {
          page.drawLine({ start: { x: margin, y: yPos }, end: { x: 595.28 - margin, y: yPos }, thickness: 0.5, color: lineColor });
        }

        // === 標題 ===
        const title = '員工離職申請表';
        const titleSize = 20;
        const titleWidth = font.widthOfTextAtSize(title, titleSize);
        drawText(title, (595.28 - titleWidth) / 2, y - titleSize, titleSize);
        y -= titleSize + 8;

        // 日期
        const today = new Date();
        const dateStr = '申請日期：' + today.getFullYear() + '/' + String(today.getMonth() + 1).padStart(2, '0') + '/' + String(today.getDate()).padStart(2, '0');
        const dateWidth = font.widthOfTextAtSize(dateStr, 10);
        drawText(dateStr, 595.28 - margin - dateWidth, y - 10, 10, gray);
        y -= 20;
        drawLine(y);
        y -= 15;

        // === 基本資料 ===
        drawText('\u25A0 基本資料', margin, y - 13, 13);
        y -= 26;

        const infoLines = [
          '所屬單位：' + finalDept.value,
          '中文姓名：' + chineseName.value,
          '英文名稱：' + englishName.value,
          '最後在職日：' + leaveDate.value,
          '手機號碼：' + (phone.value || '（未填）'),
          '私人信箱：' + (personalEmail.value || '（未填）'),
          '業務交接人：' + handoverPerson.value
        ];
        for (const line of infoLines) {
          drawText(line, margin + 10, y - 11, 11);
          y -= 18;
        }
        y -= 4;
        drawLine(y);
        y -= 15;

        // === 回收項目 ===
        drawText('\u25A0 回收項目', margin, y - 13, 13);
        y -= 26;

        const items = [
          { key: 'companyEmail', label: '公司信箱 — 停用/刪除', extra: accounts.companyEmail && accountIds.companyEmail ? ' (' + accountIds.companyEmail + ')' : '' },
          { key: 'webedit', label: '愛上新鮮後台 (webedit) — 停用', extra: accounts.webedit && accountIds.webedit ? ' (' + accountIds.webedit + ')' : '' },
          { key: 'o2cInternal', label: 'O2C 內部帳號 — 停用', extra: accounts.o2cInternal && accountIds.o2cInternal ? ' (' + accountIds.o2cInternal + ')' : '' },
          { key: 'o2cExternal', label: '員工購物後台 (O2C 外部帳號) — 停用', extra: accounts.o2cExternal && accountIds.o2cExternal ? ' (' + accountIds.o2cExternal + ')' : '' },
          { key: 'cms', label: 'CMS 帳號 — 停用', extra: accounts.cms && accountIds.cms ? ' (' + accountIds.cms + ')' : '' },
          { key: 'barcode', label: 'Barcode 帳號 — 停用', extra: accounts.barcode && accountIds.barcode ? ' (' + accountIds.barcode + ')' : '' },
          { key: 'specialSoftware', label: '特殊軟體 — 回收授權', extra: accounts.specialSoftware && softwareTags.value.length ? '：' + softwareTags.value.join(', ') : '' },
          { key: 'vpn', label: 'VPN 帳號 — 停用', extra: accounts.vpn && accountIds.vpn ? ' (' + accountIds.vpn + ')' : '' },
          { key: 'businessCard', label: '工作名片 — 回收' },
          { key: 'otherSystems', label: '其他系統', extra: accounts.otherSystems && otherSystemTags.value.length ? '：' + otherSystemTags.value.join(', ') : '' }
        ];

        const checkSize = 10;
        function drawCheckbox(x, baselineY, checked) {
          const boxY = baselineY - 1;
          page.drawRectangle({ x, y: boxY, width: checkSize, height: checkSize, borderColor: black, borderWidth: 0.8, color: checked ? rgb(0.2, 0.6, 0.35) : undefined });
          if (checked) {
            const white = rgb(1, 1, 1);
            page.drawLine({ start: { x: x + 2, y: boxY + checkSize * 0.45 }, end: { x: x + checkSize * 0.4, y: boxY + 2 }, thickness: 1.5, color: white });
            page.drawLine({ start: { x: x + checkSize * 0.4, y: boxY + 2 }, end: { x: x + checkSize - 2, y: boxY + checkSize - 2 }, thickness: 1.5, color: white });
          }
        }

        const cbX = margin + 10;
        const labelX = cbX + checkSize + 6;

        for (const item of items) {
          const checked = accounts[item.key];
          const baseline = y - 11;
          drawCheckbox(cbX, baseline, checked);
          drawText(item.label + (item.extra || ''), labelX, baseline, 11);
          y -= 19;
        }

        y -= 4;
        drawLine(y);
        y -= 15;

        // === 信箱處理（僅勾選公司信箱時） ===
        if (accounts.companyEmail) {
          drawText('\u25A0 信箱處理', margin, y - 13, 13);
          y -= 26;

          if (emailTransfer.value === 'transfer') {
            drawText('轉移至：' + transferTarget.value, margin + 10, y - 11, 11);
            y -= 18;
          } else if (emailTransfer.value === 'no-transfer') {
            if (noTransferAction.value === 'delete') {
              drawText('不轉移 — 直接刪除', margin + 10, y - 11, 11);
            } else if (noTransferAction.value === 'other') {
              drawText('不轉移 — 其他：' + (noTransferNote.value || '（未填寫）'), margin + 10, y - 11, 11);
            } else {
              drawText('不轉移（未選擇後續動作）', margin + 10, y - 11, 11);
            }
            y -= 18;
          } else {
            drawText('（未選擇）', margin + 10, y - 11, 11, gray);
            y -= 18;
          }

          y -= 4;
          drawLine(y);
          y -= 15;
        }

        // === 簽核欄 ===
        drawText('\u25A0 簽核欄', margin, y - 13, 13);
        y -= 28;

        const signLines = ['製表人', '交接人', '部門主管', '資訊長', '執行長'];
        for (const role of signLines) {
          drawText(role + '：________________    日期：______________', margin + 10, y - 11, 11);
          y -= 26;
        }

        // 下載
        const pdfBytes = await pdfDoc.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '員工離職申請表_' + chineseName.value + '.pdf';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        currentStep.value = 4;
      } catch (err) {
        console.error('PDF 產生失敗:', err);
        alert('PDF 產生失敗：' + err.message);
      } finally {
        pdfGenerating.value = false;
      }
    }

    // === Step 4: 完成 ===
    const checkedItemsText = computed(() => {
      const labels = {
        companyEmail: '公司信箱',
        webedit: '愛上新鮮後台',
        o2cInternal: 'O2C 內部帳號',
        o2cExternal: '員工購物後台',
        cms: 'CMS 帳號',
        barcode: 'Barcode 帳號',
        specialSoftware: '特殊軟體' + (softwareTags.value.length ? '（' + softwareTags.value.join('、') + '）' : ''),
        vpn: 'VPN 帳號',
        businessCard: '工作名片',
        otherSystems: '其他系統' + (otherSystemTags.value.length ? '（' + otherSystemTags.value.join('、') + '）' : '')
      };
      const selected = Object.keys(accounts).filter(k => accounts[k]).map(k => labels[k]);
      return selected.length ? selected.join('、') : '（無）';
    });

    const emailTransferSummary = computed(() => {
      if (emailTransfer.value === 'transfer') return '轉移至 ' + transferTarget.value;
      if (emailTransfer.value === 'no-transfer') {
        if (noTransferAction.value === 'delete') return '不轉移 — 直接刪除';
        if (noTransferAction.value === 'other') return '不轉移 — ' + (noTransferNote.value || '其他');
        return '不轉移';
      }
      return '（未選擇）';
    });

    function resetForm() {
      currentStep.value = 1;
      selectedDept.value = '';
      customDept.value = '';
      chineseName.value = '';
      englishName.value = '';
      leaveDate.value = '';
      phone.value = '';
      personalEmail.value = '';
      handoverPerson.value = '';
      Object.keys(accounts).forEach(k => accounts[k] = false);
      Object.keys(accountIds).forEach(k => accountIds[k] = '');
      softwareTags.value = [];
      newSoftwareTag.value = '';
      otherSystemTags.value = [];
      newOtherSystemTag.value = '';
      emailTransfer.value = '';
      transferTarget.value = '';
      noTransferAction.value = '';
      noTransferNote.value = '';
    }

    return {
      currentStep, departments, selectedDept, customDept, selectDept, canGoStep2, goStep2IfValid, finalDept,
      chineseName, englishName, leaveDate, todayDate, phone, personalEmail, handoverPerson, errors,
      onEnglishInput, validateAndGoStep3,
      accounts, accountIds, softwareTags, newSoftwareTag, addSoftwareTag, removeSoftwareTag,
      otherSystemTags, newOtherSystemTag, addOtherSystemTag, removeOtherSystemTag,
      emailTransfer, transferTarget, noTransferAction, noTransferNote,
      pdfGenerating, generatePdf,
      checkedItemsText, emailTransferSummary, resetForm
    };
  }
};
