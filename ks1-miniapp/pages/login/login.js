const api = require('../../utils/api');

function getWxCode() {
  return new Promise(resolve => {
    wx.login({
      success(res) {
        resolve(res.code || 'dev' + Date.now());
      },
      fail() {
        resolve('dev' + Date.now());
      }
    });
  });
}

Page({
  data: {
    mock: false,
    appIdConfigured: false,
    phone: '',
    loading: false
  },

  onLoad() {
    if (api.getToken() && api.getUser()) {
      wx.reLaunch({ url: '/pages/home/home' });
      return;
    }
    api.request('/api/v1/auth/wx-status').then(data => {
      this.setData({
        mock: !!data.mock,
        appIdConfigured: !!data.appIdConfigured
      });
    }).catch(() => {
      api.toast('无法连接后端服务');
    });
  },

  onPhoneInput(e) {
    this.setData({ phone: e.detail.value });
  },

  onPhoneNumber(e) {
    const detail = e.detail || {};
    if (!detail.code) {
      api.toast('需要授权手机号才能登录');
      return;
    }
    this.doLogin({ phoneCode: detail.code });
  },

  mockLogin() {
    const phone = (this.data.phone || '').trim();
    if (!/^1\d{10}$/.test(phone)) {
      api.toast('请输入 11 位手机号');
      return;
    }
    this.doLogin({ mockPhone: phone });
  },

  doLogin(payload) {
    if (this.data.loading) return;
    this.setData({ loading: true });
    getWxCode().then(code => {
      const data = Object.assign({ code: code }, payload);
      return api.request('/api/v1/auth/wx-login', { method: 'POST', data: data });
    }).then(result => {
      api.setLogin(result);
      api.toast('欢迎，' + (result.user.realName || result.user.username), 'success');
      wx.reLaunch({ url: '/pages/home/home' });
    }).catch(err => {
      api.toast(err.message);
    }).then(() => {
      this.setData({ loading: false });
    });
  }
});
