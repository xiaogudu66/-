const api = require('../../utils/api');
const config = require('../../utils/config');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SAMPLE = '[{"categoryName":"安全生产","quType":1,"content":"进入施工现场必须佩戴什么？","options":["安全帽","手套","墨镜","耳机"],"answer":"A","analysis":"进入施工现场必须正确佩戴安全帽。"}]';

function quTypeText(quType) {
  if (quType === 2) return '多选题';
  if (quType === 3) return '判断题';
  return '单选题';
}

Page({
  data: {
    tab: 'report',
    tabs: [],
    isSuper: false,
    loading: false,
    // 答题情况
    dailyList: [],
    exams: [],
    participation: null,
    examRecords: [],
    examRecordsTitle: '',
    examRecordsExamId: null,
    // 规则配置
    configs: [],
    weeklyConfigs: [],
    weeklyTotal: 0,
    // 公告
    notices: [],
    noticeTitle: '',
    noticeContent: '',
    // 日志
    logs: [],
    logKeyword: '',
    // 账号
    users: [],
    userKeyword: '',
    // 题库
    questions: [],
    categories: [],
    questionKeyword: '',
    selectedCategoryIndex: -1,
    filterCategoryId: null,
    fileName: '',
    importing: false
  },

  onLoad(options) {
    if (!api.requireLogin()) return;
    const user = api.getUser();
    if (!api.isAdmin(user)) {
      api.toast('没有管理权限');
      wx.navigateBack({ delta: 1 });
      return;
    }
    const isSuper = api.isSuper(user);
    const tabs = [{ key: 'report', name: '答题情况' }];
    if (isSuper) {
      tabs.push({ key: 'users', name: '账号' });
      tabs.push({ key: 'questions', name: '题库' });
      tabs.push({ key: 'exams', name: '考试' });
      tabs.push({ key: 'rules', name: '规则' });
      tabs.push({ key: 'notices', name: '公告' });
      tabs.push({ key: 'logs', name: '日志' });
    }
    let tab = options.tab || 'report';
    if (!tabs.some(t => t.key === tab)) tab = 'report';
    this.setData({ isSuper: isSuper, tabs: tabs, tab: tab });
    this.loadTab(tab);
  },

  onShow() {
    if (!this.loadedOnce) {
      this.loadedOnce = true;
      return;
    }
    if (api.requireLogin()) this.loadTab(this.data.tab);
  },

  onPullDownRefresh() {
    this.loadTab(this.data.tab);
    wx.stopPullDownRefresh();
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.tab) return;
    this.setData({ tab: tab, participation: null, examRecords: [], examRecordsTitle: '' });
    this.loadTab(tab);
  },

  loadTab(tab) {
    if (tab === 'report') this.loadReport();
    if (tab === 'users') this.loadUsers();
    if (tab === 'questions') this.loadQuestions();
    if (tab === 'exams') this.loadExamAdmin();
    if (tab === 'rules') this.loadRules();
    if (tab === 'notices') this.loadNotices();
    if (tab === 'logs') this.loadLogs();
  },

  /* ---------------- 答题情况 ---------------- */

  dailyPrefix() {
    return this.data.isSuper ? '/api/v1/super/daily-practice' : '/api/v1/admin/daily-practice';
  },

  loadReport() {
    this.setData({ loading: true });
    const dailyUrl = this.dailyPrefix() + '/list?days=30';
    api.request(dailyUrl).then(list => {
      this.setData({
        dailyList: (list || []).map(item => Object.assign({}, item, {
          dateText: item.practiceDate || ''
        }))
      });
    }).catch(err => api.toast(err.message));
    api.request('/api/v1/admin/exams').then(list => {
      this.setData({
        exams: (list || []).map(item => Object.assign({}, item, {
          timeText: api.fmtTime(item.startAt) + ' 至 ' + api.fmtTime(item.endAt),
          typeText: item.dailyFlag === 1 ? '每日练习' : '普通考试'
        }))
      });
    }).catch(err => api.toast(err.message)).then(() => {
      this.setData({ loading: false });
    });
  },

  viewParticipation(e) {
    const id = e.currentTarget.dataset.id;
    api.request(this.dailyPrefix() + '/participation/' + id).then(data => {
      const rows = (data.rows || []).map(row => Object.assign({}, row, {
        lastText: api.fmtTime(row.lastSubmittedAt),
        statusText: row.completed ? '已完成' : '未完成'
      }));
      this.setData({ participation: Object.assign({}, data, { rows: rows }) });
    }).catch(err => api.toast(err.message));
  },

  closeParticipation() {
    this.setData({ participation: null });
  },

  viewExamRecords(e) {
    const id = e.currentTarget.dataset.id;
    const title = e.currentTarget.dataset.title || '考试成绩';
    api.request('/api/v1/admin/exams/' + id + '/records').then(list => {
      const rows = (list || []).map(item => Object.assign({}, item, {
        passText: item.status === 1
          ? (item.score >= (item.passScore || 60) ? '及格' : '不及格')
          : '进行中',
        timeText: api.fmtTime(item.submittedAt)
      }));
      this.setData({ examRecords: rows, examRecordsTitle: title, examRecordsExamId: id });
    }).catch(err => api.toast(err.message));
  },

  closeExamRecords() {
    this.setData({ examRecords: [], examRecordsTitle: '', examRecordsExamId: null });
  },

  openRecord(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: '/pages/result/result?admin=1&recordId=' + id });
  },

  /* ---------------- 账号管理 ---------------- */

  onUserKeyword(e) {
    this.setData({ userKeyword: e.detail.value });
  },

  loadUsers() {
    this.setData({ loading: true });
    const kw = this.data.userKeyword ? '&keyword=' + encodeURIComponent(this.data.userKeyword) : '';
    api.request('/api/v1/super/users?page=1&size=100' + kw).then(res => {
      const users = ((res && res.records) || []).map(user => Object.assign({}, user, {
        roleText: api.roleText(user.roleCode),
        phoneText: user.phone || '',
        enabledText: user.enabled === 1 ? '启用' : '停用',
        isSuperRow: user.roleCode === 'SUPER_ADMIN'
      }));
      this.setData({ users: users });
    }).catch(err => api.toast(err.message)).then(() => {
      this.setData({ loading: false });
    });
  },

  toggleRole(e) {
    const id = e.currentTarget.dataset.id;
    const next = e.currentTarget.dataset.next;
    const text = next === 'ADMIN' ? '确定将该员工设为管理员吗？' : '确定取消该用户的管理员身份吗？';
    wx.showModal({
      title: '角色变更',
      content: text,
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/users/' + id + '/role?roleCode=' + next, { method: 'POST' }).then(() => {
          api.toast('角色已更新', 'success');
          this.loadUsers();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  chooseUserFile() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: res => {
        const file = res.tempFiles[0];
        const name = (file.name || '').toLowerCase();
        if (!name.endsWith('.xlsx') && !name.endsWith('.xls')) {
          api.toast('仅支持 Excel（.xlsx/.xls）文件');
          return;
        }
        this.uploadUserFile(file);
      }
    });
  },

  uploadUserFile(file) {
    wx.showLoading({ title: '导入中' });
    wx.uploadFile({
      url: config.baseUrl + '/api/v1/super/users/import',
      filePath: file.path,
      name: 'file',
      header: { Authorization: 'Bearer ' + api.getToken() },
      success: res => {
        try {
          const body = JSON.parse(res.data);
          if (body.code !== 0) {
            api.toast(body.message || '导入失败');
            return;
          }
          const data = body.data || {};
          const errors = (data.errors || []).slice(0, 3).join('；');
          wx.showModal({
            title: '导入完成',
            content: '共 ' + (data.total || 0) + ' 条，成功 ' + (data.success || 0) + ' 条，失败 '
              + (data.failed || 0) + ' 条' + (errors ? '\n' + errors : ''),
            showCancel: false
          });
          this.loadUsers();
        } catch (e) {
          api.toast('响应解析失败');
        }
      },
      fail: () => api.toast('上传失败'),
      complete: () => wx.hideLoading()
    });
  },

  toggleEnabled(e) {
    const index = Number(e.currentTarget.dataset.index);
    const user = this.data.users[index];
    if (!user) return;
    const enabled = user.enabled === 1 ? 0 : 1;
    api.request('/api/v1/super/users/' + user.id, {
      method: 'PUT',
      data: {
        username: user.username,
        realName: user.realName,
        phone: user.phone,
        deptId: user.deptId,
        roleCode: user.roleCode,
        enabled: enabled,
        password: ''
      }
    }).then(() => {
      api.toast(enabled === 1 ? '已启用' : '已停用', 'success');
      this.loadUsers();
    }).catch(err => api.toast(err.message));
  },

  deleteUser(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除账号',
      content: '删除后该员工无法再登录，确定删除吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/users/' + id, { method: 'DELETE' }).then(() => {
          api.toast('已删除', 'success');
          this.loadUsers();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  /* ---------------- 题库管理 ---------------- */

  onQuestionKeyword(e) {
    this.setData({ questionKeyword: e.detail.value });
  },

  loadQuestions() {
    this.setData({ loading: true });
    let query = '/api/v1/super/questions?page=1&size=50';
    if (this.data.questionKeyword) {
      query += '&keyword=' + encodeURIComponent(this.data.questionKeyword);
    }
    if (this.data.filterCategoryId) {
      query += '&categoryId=' + this.data.filterCategoryId;
    }
    api.request(query).then(res => {
      const rows = ((res && res.records) || []).map(q => Object.assign({}, q, {
        typeText: quTypeText(q.quType),
        optionCount: (q.options || []).length
      }));
      this.setData({ questions: rows });
    }).catch(err => api.toast(err.message));
    api.request('/api/v1/super/categories').then(list => {
      const categories = list || [];
      if (this.data.filterCategoryId && !categories.some(c => c.id === this.data.filterCategoryId)) {
        this.setData({ filterCategoryId: null });
      }
      this.setData({ categories: categories });
    }).catch(() => {}).then(() => {
      this.setData({ loading: false });
    });
  },

  filterCategory(e) {
    const id = Number(e.currentTarget.dataset.id);
    this.setData({ filterCategoryId: this.data.filterCategoryId === id ? null : id });
    this.loadQuestions();
  },

  addCategory() {
    wx.showModal({
      title: '新增题库分类',
      editable: true,
      placeholderText: '请输入分类名称，如：高压作业证题库',
      success: res => {
        if (!res.confirm) return;
        const name = (res.content || '').trim();
        if (!name) {
          api.toast('请填写分类名称');
          return;
        }
        const sortNo = this.data.categories.length + 1;
        api.request('/api/v1/super/categories', {
          method: 'POST',
          data: { categoryName: name, sortNo: sortNo, remark: '' }
        }).then(() => {
          api.toast('已新增分类', 'success');
          this.loadQuestions();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  editCategory(e) {
    const index = Number(e.currentTarget.dataset.index);
    const category = this.data.categories[index];
    if (!category) return;
    wx.showModal({
      title: '修改分类名称',
      editable: true,
      placeholderText: category.categoryName,
      content: category.categoryName,
      success: res => {
        if (!res.confirm) return;
        const name = (res.content || '').trim();
        if (!name) {
          api.toast('请填写分类名称');
          return;
        }
        api.request('/api/v1/super/categories/' + category.id, {
          method: 'PUT',
          data: { categoryName: name, sortNo: category.sortNo || 0, remark: category.remark || '' }
        }).then(() => {
          api.toast('已保存', 'success');
          this.loadQuestions();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  deleteCategory(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除题库分类',
      content: '分类下若还有题目将无法删除，确定删除该分类吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/categories/' + id, { method: 'DELETE' }).then(() => {
          api.toast('已删除', 'success');
          if (this.data.filterCategoryId === id) this.setData({ filterCategoryId: null });
          this.loadQuestions();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  onCategoryChange(e) {
    this.setData({ selectedCategoryIndex: Number(e.detail.value) });
  },

  chooseFile() {
    const idx = this.data.selectedCategoryIndex;
    if (idx < 0 || !this.data.categories[idx]) {
      api.toast('请先选择分类');
      return;
    }
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      success: res => {
        const file = res.tempFiles[0];
        const name = String(file.name || file.path || '').toLowerCase();
        if (!name.endsWith('.pdf') && !name.endsWith('.docx')) {
          api.toast('仅支持 PDF 或 Word（.docx）文件');
          return;
        }
        this.uploadFile(file, this.data.categories[idx].id);
      }
    });
  },

  uploadFile(file, categoryId) {
    if (this.data.importing) return;
    this.setData({ importing: true, fileName: file.name || '已选择文件' });
    wx.uploadFile({
      url: config.baseUrl + '/api/v1/super/questions/import-file',
      filePath: file.path,
      name: 'file',
      formData: { categoryId: String(categoryId) },
      header: { Authorization: 'Bearer ' + api.getToken() },
      success: res => {
        try {
          const body = JSON.parse(res.data);
          if (body.code === 0) {
            api.toast('成功导入 ' + body.data + ' 道题', 'success');
            this.setData({ fileName: '', selectedCategoryIndex: -1 });
            this.loadQuestions();
          } else {
            wx.showModal({
              title: '导入失败',
              content: body.message || '文件解析失败',
              showCancel: false,
              confirmText: '知道了'
            });
          }
        } catch (e) {
          api.toast('响应解析失败');
        }
      },
      fail: err => {
        api.toast('上传失败：' + (err.errMsg || ''));
      },
      complete: () => {
        this.setData({ importing: false });
      }
    });
  },

  deleteQuestion(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除题目',
      content: '确定删除这道题吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/questions/' + id, { method: 'DELETE' }).then(() => {
          api.toast('已删除', 'success');
          this.loadQuestions();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  /* ---------------- 考试管理 ---------------- */

  loadExamAdmin() {
    this.setData({ loading: true });
    api.request('/api/v1/super/exams').then(list => {
      const exams = (list || []).map(item => Object.assign({}, item, {
        timeText: api.fmtTime(item.startAt) + ' 至 ' + api.fmtTime(item.endAt),
        pubText: item.published === 1 ? '已发布' : '未发布'
      }));
      this.setData({ exams: exams });
    }).catch(err => api.toast(err.message)).then(() => {
      this.setData({ loading: false });
    });
  },

  togglePublish(e) {
    const id = e.currentTarget.dataset.id;
    const published = Number(e.currentTarget.dataset.published) === 1 ? 0 : 1;
    api.request('/api/v1/super/exams/' + id + '/publish?published=' + published, { method: 'POST' }).then(() => {
      api.toast('已更新', 'success');
      this.loadExamAdmin();
    }).catch(err => api.toast(err.message));
  },

  deleteExam(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除考试',
      content: '删除后相关考试安排不可恢复，确定删除吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/exams/' + id, { method: 'DELETE' }).then(() => {
          api.toast('已删除', 'success');
          this.loadExamAdmin();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  /* ---------------- 规则配置 ---------------- */
  loadRules() {
    this.setData({ loading: true });
    api.request('/api/v1/super/config').then(list => {
      this.setData({ configs: list || [] });
    }).catch(err => api.toast(err.message));
    api.request('/api/v1/super/weekly-config').then(list => {
      const weekly = list || [];
      this.setData({
        weeklyConfigs: weekly,
        weeklyTotal: weekly.reduce((sum, item) => sum + (Number(item.questionCount) || 0), 0)
      });
    }).catch(err => api.toast(err.message)).then(() => {
      this.setData({ loading: false });
    });
  },

  onConfigInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    const configs = this.data.configs;
    if (!configs[index]) return;
    configs[index].value = e.detail.value;
    this.setData({ configs: configs });
  },

  onConfigSwitch(e) {
    const index = Number(e.currentTarget.dataset.index);
    const configs = this.data.configs;
    if (!configs[index]) return;
    configs[index].value = e.detail.value ? 'true' : 'false';
    this.setData({ configs: configs });
  },

  saveConfig() {
    const values = {};
    this.data.configs.forEach(item => {
      values[item.key] = item.value;
    });
    api.request('/api/v1/super/config', { method: 'PUT', data: { values: values } }).then(() => {
      api.toast('规则已保存', 'success');
      this.loadRules();
    }).catch(err => api.toast(err.message));
  },

  onWeeklyInput(e) {
    const index = Number(e.currentTarget.dataset.index);
    const weekly = this.data.weeklyConfigs;
    if (!weekly[index]) return;
    weekly[index].questionCount = Number(e.detail.value) || 0;
    const total = weekly.reduce((sum, item) => sum + (Number(item.questionCount) || 0), 0);
    this.setData({ weeklyConfigs: weekly, weeklyTotal: total });
  },

  saveWeekly() {
    const items = this.data.weeklyConfigs.map(item => ({
      categoryId: item.categoryId,
      questionCount: Number(item.questionCount) || 0
    }));
    api.request('/api/v1/super/weekly-config', { method: 'PUT', data: { items: items } }).then(() => {
      api.toast('组卷配置已保存', 'success');
    }).catch(err => api.toast(err.message));
  },

  generateWeekly() {
    wx.showModal({
      title: '生成周考',
      content: '将按当前组卷配置立即生成今日周考，确定继续吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/weekly-exam/generate', { method: 'POST' }).then(result => {
          api.toast((result && result.message) || '已生成', 'success');
          this.loadExamAdmin();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  /* ---------------- 通知公告 ---------------- */

  onNoticeTitle(e) {
    this.setData({ noticeTitle: e.detail.value });
  },

  onNoticeContent(e) {
    this.setData({ noticeContent: e.detail.value });
  },

  loadNotices() {
    this.setData({ loading: true });
    api.request('/api/v1/super/notices?page=1&size=50').then(res => {
      this.setData({ notices: (res && res.records) || [] });
    }).catch(err => api.toast(err.message)).then(() => {
      this.setData({ loading: false });
    });
  },

  publishNotice() {
    const title = (this.data.noticeTitle || '').trim();
    const content = (this.data.noticeContent || '').trim();
    if (!title || !content) {
      api.toast('请填写公告标题和内容');
      return;
    }
    api.request('/api/v1/super/notices', {
      method: 'POST',
      data: { title: title, content: content, status: 1 }
    }).then(() => {
      api.toast('已发布', 'success');
      this.setData({ noticeTitle: '', noticeContent: '' });
      this.loadNotices();
    }).catch(err => api.toast(err.message));
  },

  toggleNotice(e) {
    const id = e.currentTarget.dataset.id;
    const next = Number(e.currentTarget.dataset.status) === 1 ? 0 : 1;
    api.request('/api/v1/super/notices/' + id + '/publish?status=' + next, { method: 'POST' }).then(() => {
      api.toast('已更新', 'success');
      this.loadNotices();
    }).catch(err => api.toast(err.message));
  },

  deleteNotice(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除公告',
      content: '确定删除该公告吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/super/notices/' + id, { method: 'DELETE' }).then(() => {
          api.toast('已删除', 'success');
          this.loadNotices();
        }).catch(err => api.toast(err.message));
      }
    });
  },

  /* ---------------- 操作日志 ---------------- */

  onLogKeyword(e) {
    this.setData({ logKeyword: e.detail.value });
  },

  loadLogs() {
    this.setData({ loading: true });
    const kw = this.data.logKeyword ? '&keyword=' + encodeURIComponent(this.data.logKeyword) : '';
    api.request('/api/v1/super/logs?page=1&size=100' + kw).then(res => {
      this.setData({ logs: (res && res.records) || [] });
    }).catch(err => api.toast(err.message)).then(() => {
      this.setData({ loading: false });
    });
  },

  /* ---------------- 报表导出 ---------------- */

  exportParticipation(e) {
    const id = e.currentTarget.dataset.id;
    this.downloadFile('/api/v1/admin/export/daily-participation/' + id);
  },

  exportExamRecords() {
    const id = this.data.examRecordsExamId;
    if (!id) {
      api.toast('请先查看成绩');
      return;
    }
    this.downloadFile('/api/v1/admin/export/exam-records/' + id);
  },

  downloadFile(path) {
    wx.showLoading({ title: '导出中' });
    wx.downloadFile({
      url: config.baseUrl + path,
      header: { Authorization: 'Bearer ' + api.getToken() },
      success: res => {
        if (res.statusCode !== 200) {
          api.toast('导出失败');
          return;
        }
        wx.openDocument({
          filePath: res.tempFilePath,
          fileType: 'xlsx',
          showMenu: true,
          fail: () => api.toast('文件已下载，请用其他应用打开')
        });
      },
      fail: err => api.toast('下载失败：' + ((err && err.errMsg) || '')),
      complete: () => wx.hideLoading()
    });
  }
});
