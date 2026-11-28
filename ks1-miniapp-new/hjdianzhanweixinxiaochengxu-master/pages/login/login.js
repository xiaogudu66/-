const api = require('../../utils/api');
const remote = require('../../utils/remote');

Page({
    data: {
        username: '',
        password: '',
        loading: false,
        tip: '',
    },

    onLoad() {
        const user = api.getUser();
        if (api.getToken() && user) {
            wx.reLaunch({ url: '/pages/index/index' });
            return;
        }
        const saved = wx.getStorageSync('ks1_last_username');
        if (saved) this.setData({ username: saved });
    },

    onUsernameInput(event) {
        this.setData({ username: event.detail.value });
    },

    onPasswordInput(event) {
        this.setData({ password: event.detail.value });
    },

    submit() {
        const username = String(this.data.username || '').trim();
        const password = String(this.data.password || '').trim();
        if (!username) {
            api.toast('请输入账号');
            return;
        }
        if (!password) {
            api.toast('请输入密码');
            return;
        }
        const page = this;
        this.setData({ loading: true, tip: '' });
        remote.login(username, password).then(function (data) {
            api.setLogin(data);
            wx.setStorageSync('ks1_last_username', username);
            api.toast('登录成功');
            setTimeout(function () {
                wx.reLaunch({ url: '/pages/index/index' });
            }, 300);
        }).catch(function (error) {
            page.setData({ loading: false, tip: error.message || '登录失败' });
        });
    },
});
