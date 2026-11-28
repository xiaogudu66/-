const auth = require('./utils/auth');
const api = require('./utils/api');

App({
    globalData: {
        appName: '在线考试系统',
        role: 'staff',
    },

    onLaunch() {
        // 角色由后端登录态决定，启动时读取一次供界面展示
        this.globalData.role = auth.getRole();
        if (!api.getToken() || !api.getUser()) {
            wx.reLaunch({ url: api.LOGIN_PAGE });
        }
    },

    setRole() {
        // 兼容旧调用：角色由账号决定，不再支持本机切换
        this.globalData.role = auth.getRole();
    },
});
