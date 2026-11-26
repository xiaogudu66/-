const api = require('../../utils/api');

const STUDY_MENUS = [
  { key: 'daily', name: '每日练习', desc: '今日必练与历史记录', url: '/pages/daily/daily' },
  { key: 'exams', name: '我的考试', desc: '参加已发布的考试', url: '/pages/exams/exams' },
  { key: 'records', name: '我的成绩', desc: '答题记录与答案解析', url: '/pages/records/records' },
  { key: 'wrong', name: '错题本', desc: '错题归集与反复重练', url: '/pages/wrong/wrong' }
];

Page({
  data: {
    user: null,
    roleText: '',
    initial: '考',
    phoneText: '',
    stat: null,
    menus: []
  },

  onShow() {
    if (!api.requireLogin()) return;
    this.loadUser();
    this.buildMenus();
    this.loadStat();
  },

  onPullDownRefresh() {
    this.loadStat();
    wx.stopPullDownRefresh();
  },

  loadUser() {
    const user = api.getUser() || {};
    this.setData({
      user: user,
      roleText: api.roleText(user.roleCode),
      initial: (user.realName || user.username || '考').slice(0, 1),
      phoneText: user.phone ? user.phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2') : ''
    });
    api.request('/api/v1/auth/me').then(fresh => {
      api.setUser(fresh);
      this.setData({
        user: fresh,
        roleText: api.roleText(fresh.roleCode),
        initial: (fresh.realName || fresh.username || '考').slice(0, 1),
        phoneText: fresh.phone ? fresh.phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2') : ''
      });
      this.buildMenus();
    }).catch(() => {});
  },

  buildMenus() {
    const user = api.getUser() || {};
    const menus = STUDY_MENUS.slice();
    if (api.isAdmin(user)) {
      menus.push({ key: 'report', name: '答题情况', desc: '查看员工参与与成绩', url: '/pages/admin/admin?tab=report', admin: true });
    }
    if (api.isSuper(user)) {
      menus.push({ key: 'users', name: '账号管理', desc: '指定管理员、停用账号', url: '/pages/admin/admin?tab=users', admin: true });
      menus.push({ key: 'questions', name: '题库管理', desc: '查看与批量导入题库', url: '/pages/admin/admin?tab=questions', admin: true });
      menus.push({ key: 'examAdmin', name: '考试管理', desc: '发布与删除考试', url: '/pages/admin/admin?tab=exams', admin: true });
    }
    this.setData({ menus: menus });
  },

  loadStat() {
    api.request('/api/v1/student/stat').then(stat => {
      this.setData({ stat: stat });
    }).catch(() => {});
  },

  openMenu(e) {
    const url = e.currentTarget.dataset.url;
    if (url) {
      wx.navigateTo({ url: url });
    }
  },

  openProfile() {
    wx.navigateTo({ url: '/pages/profile/profile' });
  }
});
