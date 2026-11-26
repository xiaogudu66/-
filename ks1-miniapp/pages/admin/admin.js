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
    // 账号
    users: [],
    userKeyword: '',
    // 题库
    questions: [],
    categories: [],
    questionKeyword: '',
    selectedCategoryIndex: -1,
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
      this.setData({ examRecords: rows, examRecordsTitle: title });
    }).catch(err => api.toast(err.message));
  },

  closeExamRecords() {
    this.setData({ examRecords: [], examRecordsTitle: '' });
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
    const kw = this.data.questionKeyword ? '&keyword=' + encodeURIComponent(this.data.questionKeyword) : '';
    api.request('/api/v1/super/questions?page=1&size=50' + kw).then(res => {
      const rows = ((res && res.records) || []).map(q => Object.assign({}, q, {
        typeText: quTypeText(q.quType),
        optionCount: (q.options || []).length
      }));
      this.setData({ questions: rows });
    }).catch(err => api.toast(err.message));
    api.request('/api/v1/super/categories').then(list => {
      this.setData({ categories: list || [] });
    }).catch(() => {}).then(() => {
      this.setData({ loading: false });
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
        const name = file.name.toLowerCase();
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
    this.setData({ importing: true, fileName: file.name });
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
            api.toast(body.message || '导入失败');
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
  }
});
