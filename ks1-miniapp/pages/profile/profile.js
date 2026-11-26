const api = require('../../utils/api');

Page({
  data: {
    user: null,
    realName: '',
    roleText: '',
    phone: '',
    saving: false
  },

  onShow() {
    if (!api.requireLogin()) return;
    this.load();
  },

  load() {
    const user = api.getUser() || {};
    this.setData({
      user: user,
      realName: user.realName || '',
      roleText: api.roleText(user.roleCode),
      phone: user.phone || ''
    });
    api.request('/api/v1/auth/me').then(fresh => {
      api.setUser(fresh);
      this.setData({
        user: fresh,
        realName: fresh.realName || '',
        roleText: api.roleText(fresh.roleCode),
        phone: fresh.phone || ''
      });
    }).catch(() => {});
  },

  onNameInput(e) {
    this.setData({ realName: e.detail.value });
  },

  save() {
    const realName = (this.data.realName || '').trim();
    if (!realName) {
      api.toast('请填写姓名');
      return;
    }
    if (this.data.saving) return;
    this.setData({ saving: true });
    api.request('/api/v1/auth/profile', {
      method: 'PUT',
      data: { realName: realName }
    }).then(user => {
      api.setUser(user);
      this.setData({ user: user, realName: user.realName });
      api.toast('已保存', 'success');
    }).catch(err => {
      api.toast(err.message);
    }).then(() => {
      this.setData({ saving: false });
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号吗？',
      success: res => {
        if (!res.confirm) return;
        api.clearLogin();
        wx.reLaunch({ url: '/pages/login/login' });
      }
    });
  }
});
