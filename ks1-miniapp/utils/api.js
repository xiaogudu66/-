const config = require('./config');

const TOKEN_KEY = 'ks1_token';
const USER_KEY = 'ks1_user';

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || '';
}

function getUser() {
  try {
    return wx.getStorageSync(USER_KEY) || null;
  } catch (e) {
    return null;
  }
}

function setLogin(data) {
  wx.setStorageSync(TOKEN_KEY, data.token);
  wx.setStorageSync(USER_KEY, data.user);
}

function setUser(user) {
  wx.setStorageSync(USER_KEY, user);
}

function clearLogin() {
  wx.removeStorageSync(TOKEN_KEY);
  wx.removeStorageSync(USER_KEY);
}

function isAdmin(user) {
  const u = user || getUser();
  return !!u && (u.roleCode === 'ADMIN' || u.roleCode === 'SUPER_ADMIN');
}

function isSuper(user) {
  const u = user || getUser();
  return !!u && u.roleCode === 'SUPER_ADMIN';
}

function roleText(roleCode) {
  if (roleCode === 'SUPER_ADMIN') return '超级管理员';
  if (roleCode === 'ADMIN') return '管理员';
  return '普通员工';
}

function requireLogin() {
  if (!getToken() || !getUser()) {
    wx.reLaunch({ url: '/pages/login/login' });
    return false;
  }
  return true;
}

function toast(title, icon) {
  wx.showToast({ title: title || '', icon: icon || 'none', duration: 2200 });
}

function request(path, options) {
  const opts = options || {};
  const header = Object.assign(
    { 'Content-Type': 'application/json' },
    getToken() ? { Authorization: 'Bearer ' + getToken() } : {},
    opts.header || {}
  );
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.baseUrl + path,
      method: opts.method || 'GET',
      data: opts.data,
      header: header,
      timeout: 20000,
      success(res) {
        const body = res.data;
        if (!body || typeof body !== 'object' || typeof body.code === 'undefined') {
          reject(new Error('服务异常（' + res.statusCode + '）'));
          return;
        }
        if (body.code === 0) {
          resolve(body.data);
          return;
        }
        if (body.code === 401) {
          clearLogin();
          wx.reLaunch({ url: '/pages/login/login' });
        }
        reject(new Error(body.message || '操作失败'));
      },
      fail(err) {
        reject(new Error('网络异常：' + ((err && err.errMsg) || '请检查后端是否启动')));
      }
    });
  });
}

function fmtTime(value) {
  if (!value) return '--';
  return String(value).replace('T', ' ').slice(0, 16);
}

function todayStr() {
  const d = new Date();
  const p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

module.exports = {
  getToken,
  getUser,
  setLogin,
  setUser,
  clearLogin,
  isAdmin,
  isSuper,
  roleText,
  requireLogin,
  toast,
  request,
  fmtTime,
  todayStr
};
