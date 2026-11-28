const api = require('../../utils/api');

const STUDY_MENUS = [
  { key: 'daily', name: '每日练习', desc: '今日必练与历史记录', url: '/pages/daily/daily' },
  { key: 'exams', name: '我的考试', desc: '参加已发布的考试', url: '/pages/exams/exams' },
  { key: 'records', name: '我的成绩', desc: '答题记录与答案解析', url: '/pages/records/records' },
  { key: 'wrong', name: '错题本', desc: '错题归集与反复重练', url: '/pages/wrong/wrong' },
  { key: 'favorites', name: '收藏夹', desc: '重点题目集中复习', url: '/pages/favorites/favorites' },
  { key: 'browse', name: '题库浏览', desc: '按分类查看与练习题目', url: '/pages/browse/browse' }
];

Page({
  data: {
    user: null,
    roleText: '',
    initial: '考',
    phoneText: '',
    stat: null,
    notices: [],
    trend: [],
    weak: [],
    menus: []
  },

  onShow() {
    if (!api.requireLogin()) return;
    this.loadUser();
    this.buildMenus();
    this.loadStat();
    this.loadNotices();
    this.loadTrend();
  },

  onPullDownRefresh() {
    this.loadStat();
    this.loadNotices();
    this.loadTrend();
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
      menus.push({ key: 'rules', name: '规则配置', desc: '题量、合格分与周考组卷', url: '/pages/admin/admin?tab=rules', admin: true });
      menus.push({ key: 'notices', name: '通知公告', desc: '发布学习与考核通知', url: '/pages/admin/admin?tab=notices', admin: true });
      menus.push({ key: 'logs', name: '操作日志', desc: '登录、答题与管理留痕', url: '/pages/admin/admin?tab=logs', admin: true });
    }
    this.setData({ menus: menus });
  },

  loadStat() {
    api.request('/api/v1/student/stat').then(stat => {
      this.setData({ stat: stat });
    }).catch(() => {});
  },

  loadNotices() {
    api.request('/api/v1/student/notices?limit=3').then(list => {
      this.setData({ notices: list || [] });
    }).catch(() => {});
  },

  loadTrend() {
    api.request('/api/v1/student/stat/trend').then(res => {
      const trend = ((res && res.trend) || []).map(item => Object.assign({}, item, {
        dayText: (item.day || '').slice(5),
        rate: item.answerCount ? Math.round(item.correctCount * 100 / item.answerCount) : 0
      }));
      this.setData({ trend: trend, weak: (res && res.weakCategories) || [] });
    }).catch(() => {});
  },

  openNotice(e) {
    const index = Number(e.currentTarget.dataset.index);
    const notice = this.data.notices[index];
    if (!notice) return;
    wx.showModal({
      title: notice.title || '通知公告',
      content: notice.content || '',
      showCancel: false,
      confirmText: '知道了'
    });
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
