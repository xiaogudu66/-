// 后端接口访问层：登录态存取、统一请求封装、角色判断。
// 所有页面数据都来自后端，不再使用本机伪数据。

const config = require('./config');

const TOKEN_KEY = 'ks1_token';
const USER_KEY = 'ks1_user';
const LOGIN_PAGE = '/pages/login/login';

function getToken() {
    try {
        return wx.getStorageSync(TOKEN_KEY) || '';
    } catch (error) {
        return '';
    }
}

function getUser() {
    try {
        return wx.getStorageSync(USER_KEY) || null;
    } catch (error) {
        return null;
    }
}

function setLogin(data) {
    wx.setStorageSync(TOKEN_KEY, data.token);
    wx.setStorageSync(USER_KEY, data.user || null);
}

function setUser(user) {
    wx.setStorageSync(USER_KEY, user || null);
}

function clearLogin() {
    try {
        wx.removeStorageSync(TOKEN_KEY);
        wx.removeStorageSync(USER_KEY);
    } catch (error) {
        // 忽略存储异常
    }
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
        wx.reLaunch({ url: LOGIN_PAGE });
        return false;
    }
    return true;
}

function gotoLogin() {
    clearLogin();
    wx.reLaunch({ url: LOGIN_PAGE });
}

function toast(title, icon) {
    wx.showToast({ title: title || '', icon: icon || 'none', duration: 2200 });
}

function buildUrl(path, params) {
    let url = config.baseUrl + path;
    if (!params) return url;
    const parts = [];
    Object.keys(params).forEach(function (key) {
        const value = params[key];
        if (value === undefined || value === null || value === '') return;
        parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(value));
    });
    if (parts.length > 0) {
        url += (url.indexOf('?') >= 0 ? '&' : '?') + parts.join('&');
    }
    return url;
}

/**
 * 统一请求。
 * options: { method, data, params, silent }
 * 返回 Promise，resolve 的是后端 ApiResult 里的 data。
 */
function request(path, options) {
    const opts = options || {};
    const header = Object.assign(
        { 'Content-Type': 'application/json' },
        getToken() ? { Authorization: 'Bearer ' + getToken() } : {},
        opts.header || {}
    );
    return new Promise(function (resolve, reject) {
        wx.request({
            url: buildUrl(path, opts.params),
            method: opts.method || 'GET',
            data: opts.data,
            header: header,
            timeout: 20000,
            success: function (res) {
                const body = res.data;
                if (!body || typeof body !== 'object' || typeof body.code === 'undefined') {
                    reject(new Error('服务异常（HTTP ' + res.statusCode + '）'));
                    return;
                }
                if (body.code === 0) {
                    resolve(body.data);
                    return;
                }
                if (body.code === 401) {
                    gotoLogin();
                    reject(new Error('登录已过期，请重新登录'));
                    return;
                }
                const message = body.message || '操作失败';
                if (!opts.silent) toast(message);
                reject(new Error(message));
            },
            fail: function (err) {
                const message = '网络异常：' + ((err && err.errMsg) || '请检查后端是否启动');
                if (!opts.silent) toast(message);
                reject(new Error(message));
            },
        });
    });
}

module.exports = {
    baseUrl: config.baseUrl,
    LOGIN_PAGE: LOGIN_PAGE,
    getToken: getToken,
    getUser: getUser,
    setLogin: setLogin,
    setUser: setUser,
    clearLogin: clearLogin,
    isAdmin: isAdmin,
    isSuper: isSuper,
    roleText: roleText,
    requireLogin: requireLogin,
    gotoLogin: gotoLogin,
    toast: toast,
    request: request,
};
