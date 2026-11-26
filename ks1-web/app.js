/* 考试1号 前端脚本（原生 JS 单页应用） */
(function () {
    'use strict';

    var TOKEN_KEY = 'ks1_token';
    var USER_KEY = 'ks1_user';
    var state = {
        token: localStorage.getItem(TOKEN_KEY) || '',
        user: null
    };
    try {
        state.user = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch (e) {
        state.user = null;
    }

    var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    var TYPE_TEXT = { 1: '单选题', 2: '多选题', 3: '判断题' };
    var examSession = null; // 当前答题数据
    var timerHandle = null;

    /* ---------------- 基础工具 ---------------- */

    function esc(v) {
        return (v === null || v === undefined ? '' : String(v)).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function h(html) {
        var t = document.createElement('template');
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
    }

    function qs(sel, root) {
        return (root || document).querySelector(sel);
    }

    function qsa(sel, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    }

    function fmtTime(v) {
        return v ? String(v).replace('T', ' ').slice(0, 16) : '--';
    }

    function toApiTime(v) {
        if (!v) return null;
        return String(v).replace('T', ' ').length === 16 ? String(v).replace('T', ' ') + ':00' : String(v).replace('T', ' ');
    }

    function todayStr() {
        var d = new Date();
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }

    function toast(msg, isErr) {
        var old = qs('.toast');
        if (old) old.remove();
        var box = h('<div class="toast' + (isErr ? ' err' : '') + '">' + esc(msg) + '</div>');
        document.body.appendChild(box);
        setTimeout(function () {
            if (box.parentNode) box.parentNode.removeChild(box);
        }, 2600);
    }

    function api(path, options) {
        options = options || {};
        var headers = { 'Content-Type': 'application/json' };
        if (state.token) headers.Authorization = 'Bearer ' + state.token;
        // 前后分离部署时可通过 window.KS1_API_BASE 指定后端地址（如 http://127.0.0.1:8201）
        var url = (window.KS1_API_BASE || '') + path;
        return fetch(url, {
            method: options.method || 'GET',
            headers: headers,
            body: options.body ? JSON.stringify(options.body) : undefined
        }).then(function (res) {
            return res.text().then(function (text) {
                var data = null;
                try {
                    data = text ? JSON.parse(text) : null;
                } catch (e) {
                    data = null;
                }
                if (!data) throw new Error('服务异常（' + res.status + '）');
                if (data.code !== 0) {
                    if (data.code === 401) {
                        clearLogin();
                        go('#/login');
                    }
                    throw new Error(data.message || '操作失败');
                }
                return data.data;
            });
        });
    }

    function openModal(title, bodyHtml, onOk, okText) {
        var mask = h('<div class="mask">'
            + '<div class="dialog"><header><span>' + esc(title) + '</span>'
            + '<button class="close" type="button">×</button></header>'
            + '<div class="body">' + bodyHtml + '</div>'
            + '<footer><button class="btn gray cancel" type="button">取消</button>'
            + '<button class="btn ok" type="button">' + esc(okText || '保存') + '</button></footer>'
            + '</div></div>');
        document.body.appendChild(mask);
        function close() {
            if (mask.parentNode) mask.parentNode.removeChild(mask);
        }
        qs('.close', mask).onclick = close;
        qs('.cancel', mask).onclick = close;
        qs('.ok', mask).onclick = function () {
            var btn = this;
            btn.disabled = true;
            Promise.resolve(onOk(qs('.body', mask), mask)).then(function () {
                close();
            }).catch(function (e) {
                toast(e.message || '操作失败', true);
            }).then(function () {
                btn.disabled = false;
            });
        };
        return mask;
    }

    function confirmAction(text, fn) {
        var mask = h('<div class="mask"><div class="dialog" style="max-width:400px">'
            + '<header><span>请确认</span><button class="close" type="button">×</button></header>'
            + '<div class="body">' + esc(text) + '</div>'
            + '<footer><button class="btn gray cancel" type="button">取消</button>'
            + '<button class="btn" id="cfm-ok" type="button">确定</button></footer></div></div>');
        document.body.appendChild(mask);
        function close() {
            if (mask.parentNode) mask.parentNode.removeChild(mask);
        }
        qs('.close', mask).onclick = close;
        qs('.cancel', mask).onclick = close;
        qs('#cfm-ok', mask).onclick = function () {
            close();
            fn();
        };
    }

    /* ---------------- 登录态 ---------------- */

    function saveLogin(data) {
        state.token = data.token;
        state.user = data.user;
        localStorage.setItem(TOKEN_KEY, data.token);
        localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    }

    function clearLogin() {
        state.token = '';
        state.user = null;
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    }

    function logout() {
        clearLogin();
        go('#/login');
    }

    function isAdmin() {
        return state.user && (state.user.roleCode === 'ADMIN' || state.user.roleCode === 'SUPER_ADMIN');
    }

    function isSuper() {
        return state.user && state.user.roleCode === 'SUPER_ADMIN';
    }

    function homeHash() {
        if (isSuper()) return '#/super/dashboard';
        if (isAdmin()) return '#/admin/dashboard';
        return '#/student/daily';
    }

    /* ---------------- 路由 ---------------- */

    function go(hash) {
        if (location.hash === hash) {
            render();
        } else {
            location.hash = hash;
        }
    }

    var app = function () {
        return document.getElementById('app');
    };

    function render() {
        if (timerHandle) {
            clearInterval(timerHandle);
            timerHandle = null;
        }
        if (!state.token || !state.user) {
            renderLogin();
            return;
        }
        var hash = location.hash.replace(/^#\/?/, '');
        if (!hash || hash === 'login') {
            go(homeHash());
            return;
        }
        if (hash.indexOf('super/') === 0 && !isSuper()) {
            go(homeHash());
            return;
        }
        if (hash.indexOf('admin/') === 0 && !isAdmin()) {
            go(homeHash());
            return;
        }
        if (hash === 'super/dashboard') return pageSuperDashboard();
        if (hash === 'super/users') return pageUsers();
        if (hash === 'super/questions') return pageQuestions();
        if (hash === 'super/papers') return pagePapers();
        if (hash === 'super/exams') return pageExams();
        if (hash === 'super/daily') return pageAdminDaily();
        if (hash === 'super/reports') return pageAdminReports();
        if (hash === 'admin/dashboard') return pageDashboard();
        if (hash === 'admin/reports') return pageAdminReports();
        if (hash === 'student/daily') return pageStudentDaily();
        if (hash === 'student/exams') return pageStudentExams();
        if (hash === 'student/records') return pageStudentRecords();
        if (hash === 'student/wrong') return pageWrongBook();
        go(homeHash());
    }

    /* ---------------- 页面骨架 ---------------- */

    function menusForRole() {
        if (isSuper()) {
            return [
                ['super/dashboard', '控制台'],
                ['super/reports', '答题情况'],
                ['super/users', '账号管理'],
                ['super/questions', '题库管理'],
                ['super/papers', '试卷管理'],
                ['super/exams', '考试管理'],
                ['super/daily', '每日练习']
            ];
        }
        if (isAdmin()) {
            return [
                ['admin/dashboard', '概览'],
                ['admin/reports', '答题情况'],
                ['student/daily', '我的每日练习'],
                ['student/exams', '我的考试'],
                ['student/records', '我的成绩'],
                ['student/wrong', '错题本']
            ];
        }
        return [
            ['student/daily', '每日练习'],
            ['student/exams', '我的考试'],
            ['student/records', '我的成绩'],
            ['student/wrong', '错题本']
        ];
    }

    var TITLES = {
        'super/dashboard': '超级管理控制台',
        'super/users': '账号与角色管理',
        'super/questions': '题库管理',
        'super/papers': '试卷管理',
        'super/exams': '考试管理',
        'super/daily': '每日练习',
        'super/reports': '答题情况',
        'admin/dashboard': '概览',
        'admin/reports': '员工答题情况',
        'student/daily': '每日练习',
        'student/exams': '我的考试',
        'student/records': '我的成绩',
        'student/wrong': '错题本'
    };

    function layout(contentHtml) {
        var hash = location.hash.replace(/^#\/?/, '');
        var menus = menusForRole();
        var menuHtml = menus.map(function (m) {
            return '<a href="#/' + m[0] + '" class="' + (hash === m[0] ? 'active' : '') + '">'
                + '<span class="txt">' + m[1] + '</span></a>';
        }).join('');
        var roleName = isSuper() ? '超级管理员' : (isAdmin() ? '管理员' : '学员');
        var brandTitle = isSuper() ? '超级管理控制台' : '考试1号';
        var brandSub = isSuper() ? '统一管理平台' : (isAdmin() ? '管理员端' : '在线学习平台');
        app().innerHTML = '<div class="layout">'
            + '<aside class="sidebar"><div class="brand"><span>' + brandTitle + '</span><small>' + brandSub + '</small></div>'
            + '<nav class="menu">' + menuHtml + '</nav>'
            + '<div class="foot">' + esc(roleName) + '端</div></aside>'
            + '<div class="main"><div class="topbar"><div class="title">' + esc(TITLES[hash] || '考试1号') + '</div>'
            + '<div class="who"><span>' + esc(state.user.realName || state.user.username) + '</span>'
            + '<button class="btn gray small" id="btn-pwd" type="button">修改密码</button>'
            + '<button class="btn gray small" id="btn-logout" type="button">退出</button></div></div>'
            + '<div class="content" id="page">' + contentHtml + '</div></div></div>';
        qs('#btn-logout').onclick = logout;
        qs('#btn-pwd').onclick = openChangePassword;
        return qs('#page');
    }

    function openChangePassword() {
        openModal('修改密码',
            '<div class="field"><label>原密码</label><input type="password" id="cp-old"></div>'
            + '<div class="field"><label>新密码（至少 6 位）</label><input type="password" id="cp-new"></div>',
            function (body) {
                var oldPwd = qs('#cp-old', body).value;
                var newPwd = qs('#cp-new', body).value;
                return api('/api/v1/auth/password', {
                    method: 'POST',
                    body: { oldPassword: oldPwd, newPassword: newPwd }
                }).then(function () {
                    toast('密码已修改，请重新登录');
                    logout();
                });
            });
    }

    /* ---------------- 登录页 ---------------- */

    function renderLogin() {
        app().innerHTML = '<div class="login-wrap"><div class="login-card">'
            + '<h1>考试1号</h1><p class="sub">在线考试与练习系统</p>'
            + '<div class="field"><label>账号</label><input id="lg-user" autocomplete="username" placeholder="请输入账号"></div>'
            + '<div class="field"><label>密码</label><input id="lg-pass" type="password" autocomplete="current-password" placeholder="请输入密码"></div>'
            + '<button class="btn block" id="lg-btn" type="button">登 录</button>'
            + '</div></div>';
        var username = qs('#lg-user');
        var password = qs('#lg-pass');
        var btn = qs('#lg-btn');
        function submit() {
            btn.disabled = true;
            api('/api/v1/auth/login', {
                method: 'POST',
                body: { username: username.value.trim(), password: password.value }
            }).then(function (data) {
                saveLogin(data);
                toast('欢迎回来，' + (data.user.realName || data.user.username));
                go(homeHash());
            }).catch(function (e) {
                toast(e.message, true);
            }).then(function () {
                btn.disabled = false;
            });
        }
        btn.onclick = submit;
        password.onkeydown = function (e) {
            if (e.key === 'Enter') submit();
        };
        username.focus();
    }

    /* ---------------- 管理端：概览 ---------------- */

    function pageDashboard() {
        var page = layout('<div class="empty">正在加载…</div>');
        api('/api/v1/admin/stat').then(function (s) {
            page.innerHTML = '<div class="stats">'
                + statBox(s.userCount, '用户数')
                + statBox(s.questionCount, '题目数')
                + statBox(s.examCount, '考试数')
                + statBox(s.recordCount, '作答记录')
                + statBox(s.submittedCount, '已交卷')
                + statBox(s.avgScore, '平均分')
                + '</div>'
                + '<div class="card"><h3>管理员工作台</h3>'
                + '<p style="color:#6b7c74;line-height:1.9">管理员可以正常参加每日练习和考试，也可以查看普通员工的答题与参与情况。'
                + '账号、题库、试卷和考试安排由超级管理员统一维护。</p>'
                + '<div style="display:flex;gap:12px;flex-wrap:wrap">'
                + '<button class="btn" id="ad-go-report" type="button">查看员工答题情况</button>'
                + '<button class="btn gray" id="ad-go-practice" type="button">去我的每日练习</button></div></div>';
            qs('#ad-go-report').onclick = function () { go('#/admin/reports'); };
            qs('#ad-go-practice').onclick = function () { go('#/student/daily'); };
        }).catch(function (e) {
            page.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    }

    /* ---------------- 超级管理：控制台 ---------------- */

    function pageSuperDashboard() {
        var page = layout('<div class="empty">正在加载…</div>');
        api('/api/v1/admin/stat').then(function (s) {
            page.innerHTML = '<div class="stats">'
                + statBox(s.userCount, '账号数')
                + statBox(s.questionCount, '题目数')
                + statBox(s.paperCount, '试卷数')
                + statBox(s.examCount, '考试数')
                + statBox(s.recordCount, '作答记录')
                + statBox(s.submittedCount, '已交卷')
                + statBox(s.avgScore, '平均分')
                + '</div>'
                + '<div class="card"><h3>超级管理员控制台</h3>'
                + '<p style="color:#6b7c74;line-height:1.9">超级管理员拥有全部权限，与普通员工、管理员分开管理。'
                + '可以维护所有账号、指定管理员、导入题库、管理试卷与考试，并查看全体人员答题情况。</p>'
                + '<div style="display:flex;gap:12px;flex-wrap:wrap">'
                + '<button class="btn" id="sd-users" type="button">账号与角色管理</button>'
                + '<button class="btn" id="sd-import" type="button">导入题库</button>'
                + '<button class="btn gray" id="sd-exams" type="button">考试安排</button>'
                + '<button class="btn gray" id="sd-reports" type="button">查看答题情况</button></div></div>';
            qs('#sd-users').onclick = function () { go('#/super/users'); };
            qs('#sd-import').onclick = function () { go('#/super/questions'); };
            qs('#sd-exams').onclick = function () { go('#/super/exams'); };
            qs('#sd-reports').onclick = function () { go('#/super/reports'); };
        }).catch(function (e) {
            page.innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    }

    /* ---------------- 管理员/超级管理：答题情况（只读） ---------------- */

    function pageAdminReports() {
        var page = layout('<div class="card"><h3>每日练习参与情况</h3>'
            + '<div id="rp-daily" class="empty">正在加载…</div></div>'
            + '<div class="card"><h3>考试成绩情况</h3><div id="rp-exams" class="empty">正在加载…</div></div>');
        loadReportDaily(page);
        loadReportExams(page);
    }

    function loadReportDaily(page) {
        api('/api/v1/admin/daily-practice/list?days=30').then(function (list) {
            var box = qs('#rp-daily', page);
            box.className = '';
            if (!list || !list.length) {
                box.innerHTML = '<div class="empty">最近 30 天没有每日练习记录</div>';
                return;
            }
            var rows = list.map(function (p) {
                return '<tr><td>' + esc(p.practiceDate) + '</td><td>' + esc(p.title) + '</td>'
                    + '<td>' + (p.questionCount || 0) + ' 题</td>'
                    + '<td>' + (p.participantCount || 0) + ' 人</td>'
                    + '<td>' + (p.completedCount || 0) + ' 人</td>'
                    + '<td><button class="btn gray small" data-rp="' + p.id + '" type="button">参与明细</button></td></tr>';
            }).join('');
            box.innerHTML = '<table class="grid"><thead><tr><th>日期</th><th>练习</th><th>题量</th>'
                + '<th>参与人数</th><th>已完成</th><th>操作</th></tr></thead><tbody>'
                + rows + '</tbody></table>';
            qsa('[data-rp]', box).forEach(function (btn) {
                btn.onclick = function () {
                    showParticipation(btn.getAttribute('data-rp'));
                };
            });
        }).catch(function (e) {
            qs('#rp-daily', page).innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    }

    function loadReportExams(page) {
        api('/api/v1/admin/exams').then(function (list) {
            var box = qs('#rp-exams', page);
            box.className = '';
            if (!list || !list.length) {
                box.innerHTML = '<div class="empty">暂无考试</div>';
                return;
            }
            var rows = list.map(function (e) {
                return '<tr><td>' + esc(e.title) + '</td>'
                    + '<td>' + (e.dailyFlag === 1 ? '<span class="tag amber">每日练习</span>' : '<span class="tag gray">普通考试</span>') + '</td>'
                    + '<td>' + fmtTime(e.startAt) + ' 至 ' + fmtTime(e.endAt) + '</td>'
                    + '<td>' + (e.questionCount || 0) + ' 题</td>'
                    + '<td><button class="btn gray small" data-er="' + e.id + '" type="button">查看成绩</button></td></tr>';
            }).join('');
            box.innerHTML = '<table class="grid"><thead><tr><th>名称</th><th>类型</th><th>时间</th>'
                + '<th>题量</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table>';
            qsa('[data-er]', box).forEach(function (btn) {
                btn.onclick = function () {
                    viewExamRecords(btn.getAttribute('data-er'));
                };
            });
        }).catch(function (e) {
            qs('#rp-exams', page).innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    }

    function statBox(num, label) {
        return '<div class="stat"><div class="num">' + esc(num === null || num === undefined ? 0 : num) + '</div>'
            + '<div class="lbl">' + esc(label) + '</div></div>';
    }

    /* ---------------- 管理端：每日练习 ---------------- */

    function pageAdminDaily() {
        var page = layout('<div id="ad-info" class="empty">正在加载…</div>'
            + '<div class="card"><div class="toolbar"><h3 style="margin:0">每日练习记录</h3>'
            + '<span class="grow"></span>'
            + '<button class="btn" id="ad-gen" type="button">立即生成今日练习</button>'
            + '<button class="btn gray" id="ad-holiday" type="button">节假日设置</button></div>'
            + '<div id="ad-list" class="empty">正在加载…</div></div>');
        loadAdminDaily(page);
        qs('#ad-gen', page).onclick = function () {
            var btn = this;
            btn.disabled = true;
            api('/api/v1/super/daily-practice/generate?force=true', { method: 'POST' }).then(function (r) {
                toast((r && r.message) || '已处理');
                loadAdminDaily(page);
            }).catch(function (e) {
                toast(e.message, true);
            }).then(function () {
                btn.disabled = false;
            });
        };
        qs('#ad-holiday', page).onclick = function () {
            openHolidayModal(page);
        };
    }

    function loadAdminDaily(page) {
        Promise.all([
            api('/api/v1/super/daily-practice/config'),
            api('/api/v1/super/daily-practice/list?days=30')
        ]).then(function (res) {
            var cfg = res[0] || {};
            var list = res[1] || [];
            var info = qs('#ad-info', page);
            info.className = '';
            info.innerHTML = '<div class="card"><h3>自动组卷设置</h3>'
                + '<p style="color:#6b7c74;line-height:2;margin:0">'
                + '状态：' + (cfg.enabled ? '<span class="tag">已开启</span>' : '<span class="tag red">已关闭</span>')
                + '　每日自动组卷时间：<strong>' + esc(cfg.cron || '--') + '</strong>'
                + '　抽题数量：<strong>' + (cfg.questionCount || 0) + '</strong> 题'
                + '　答题时长：<strong>' + (cfg.durationMinutes || 0) + '</strong> 分钟'
                + '　及格分：<strong>' + (cfg.passScore || 0) + '</strong>'
                + '　允许重练：<strong>' + (cfg.maxAttempts || 0) + '</strong> 次'
                + '　周末自动跳过：<strong>' + (cfg.skipWeekend ? '是' : '否') + '</strong>'
                + '　强制参与：<strong>' + (cfg.enforce ? '是' : '否') + '</strong><br>'
                + '每个工作日自动随机抽题组卷并推送给全体人员，节假日与周末不生成；交卷后立即展示标准答案与解析，答错题目自动归入个人错题库。</p></div>';

            var box = qs('#ad-list', page);
            box.className = '';
            if (!list.length) {
                box.innerHTML = '<div class="empty">最近 30 天还没有生成练习</div>';
                return;
            }
            var rows = list.map(function (p) {
                return '<tr><td>' + esc(p.practiceDate) + '</td><td>' + esc(p.title) + '</td>'
                    + '<td>' + (p.questionCount || 0) + ' 题 / ' + (p.totalScore || 0) + ' 分</td>'
                    + '<td>' + (p.participantCount || 0) + ' 人</td>'
                    + '<td>' + (p.completedCount || 0) + ' 人' + ((p.participantCount || 0) > 0
                        ? '（' + Math.round((p.completedCount || 0) * 100 / p.participantCount) + '%）' : '') + '</td>'
                    + '<td>' + fmtTime(p.createdAt) + '</td>'
                    + '<td><button class="btn gray small" data-part="' + p.id + '" type="button">参与情况</button></td></tr>';
            }).join('');
            box.innerHTML = '<table class="grid"><thead><tr><th>日期</th><th>练习名称</th><th>题量</th>'
                + '<th>参与人数</th><th>已完成</th><th>生成时间</th><th>操作</th></tr></thead><tbody>'
                + rows + '</tbody></table>';
            qsa('[data-part]', box).forEach(function (btn) {
                btn.onclick = function () {
                    showParticipation(btn.getAttribute('data-part'));
                };
            });
        }).catch(function (e) {
            qs('#ad-info', page).innerHTML = '<div class="card"><div class="empty">' + esc(e.message) + '</div></div>';
        });
    }

    function showParticipation(practiceId) {
        var base = isSuper() ? '/api/v1/super/daily-practice' : '/api/v1/admin/daily-practice';
        api(base + '/participation/' + practiceId).then(function (data) {
            var rows = (data.rows || []).map(function (r) {
                return '<tr><td>' + esc(r.realName || '--') + '</td><td>' + esc(r.username) + '</td>'
                    + '<td>' + esc(r.deptName || '--') + '</td>'
                    + '<td>' + (r.attemptCount || 0) + '</td>'
                    + '<td>' + (r.completed ? (r.bestScore || 0) : '--') + '</td>'
                    + '<td>' + (r.completed ? '<span class="tag">已完成</span>' : '<span class="tag red">未完成</span>') + '</td>'
                    + '<td>' + fmtTime(r.lastSubmittedAt) + '</td></tr>';
            }).join('');
            openModal('参与情况：' + esc(data.title || '') + '（' + esc(data.practiceDate || '') + '）',
                '<p style="margin-top:0">应参与 ' + (data.totalUsers || 0) + ' 人，已完成 '
                + '<strong style="color:#16794f">' + (data.completedUsers || 0) + '</strong> 人，'
                + '未完成 ' + Math.max(0, (data.totalUsers || 0) - (data.completedUsers || 0)) + ' 人</p>'
                + '<table class="grid"><thead><tr><th>姓名</th><th>账号</th><th>部门</th>'
                + '<th>作答次数</th><th>最好成绩</th><th>状态</th><th>最近交卷</th></tr></thead><tbody>'
                + (rows || '<tr><td colspan="7" class="empty">暂无人员</td></tr>') + '</tbody></table>',
                function () { }, '关闭');
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    function openHolidayModal(page) {
        var year = new Date().getFullYear();
        var mask = openModal('节假日设置',
            '<p style="margin-top:0;color:#6b7c74;font-size:13px">节假日不生成练习；调休上班日即使周末也必须练习。</p>'
            + '<div class="row2"><div class="field"><label>日期</label><input id="hd-date" type="date"></div>'
            + '<div class="field"><label>类型</label><select id="hd-type">'
            + '<option value="1">节假日（不练习）</option><option value="2">调休上班（必须练习）</option>'
            + '</select></div></div>'
            + '<div class="row2"><div class="field"><label>名称</label><input id="hd-name" placeholder="如：国庆节"></div>'
            + '<div class="field"><label>备注</label><input id="hd-remark"></div></div>'
            + '<button class="btn" id="hd-add" type="button">添加</button>'
            + '<div class="toolbar" style="margin-top:18px"><label style="white-space:nowrap">年份</label>'
            + '<input id="hd-year" type="number" value="' + year + '" style="width:100px">'
            + '<button class="btn gray small" id="hd-refresh" type="button">查询</button></div>'
            + '<div id="hd-list" class="empty">加载中…</div>',
            function () { return Promise.resolve(); }, '关闭');

        function refresh() {
            api('/api/v1/super/daily-practice/holidays?year=' + year).then(function (list) {
                var rows = (list || []).map(function (h) {
                    return '<tr><td>' + esc(h.holidayDate) + '</td><td>' + esc(h.holidayName || '--') + '</td>'
                        + '<td>' + (h.dayType === 2 ? '<span class="tag amber">调休上班</span>' : '<span class="tag gray">节假日</span>') + '</td>'
                        + '<td>' + esc(h.remark || '') + '</td>'
                        + '<td><button class="btn danger small" data-hdel="' + h.id + '" type="button">删除</button></td></tr>';
                }).join('');
                var box = qs('#hd-list', mask);
                box.className = '';
                box.innerHTML = '<table class="grid"><thead><tr><th>日期</th><th>名称</th><th>类型</th>'
                    + '<th>备注</th><th>操作</th></tr></thead><tbody>'
                    + (rows || '<tr><td colspan="5" class="empty">该年份暂无配置</td></tr>') + '</tbody></table>';
                qsa('[data-hdel]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-hdel');
                        confirmAction('确定删除该节假日配置吗？', function () {
                            api('/api/v1/super/daily-practice/holidays/' + id, { method: 'DELETE' }).then(function () {
                                toast('已删除');
                                refresh();
                            }).catch(function (e) {
                                toast(e.message, true);
                            });
                        });
                    };
                });
            }).catch(function (e) {
                qs('#hd-list', mask).innerHTML = esc(e.message);
            });
        }

        qs('#hd-add', mask).onclick = function () {
            var date = qs('#hd-date', mask).value;
            if (!date) {
                toast('请选择日期', true);
                return;
            }
            api('/api/v1/super/daily-practice/holidays', {
                method: 'POST',
                body: {
                    holidayDate: date,
                    holidayName: qs('#hd-name', mask).value.trim(),
                    dayType: Number(qs('#hd-type', mask).value || 1),
                    remark: qs('#hd-remark', mask).value.trim()
                }
            }).then(function () {
                toast('已保存');
                qs('#hd-date', mask).value = '';
                qs('#hd-name', mask).value = '';
                qs('#hd-remark', mask).value = '';
                year = Number(qs('#hd-year', mask).value || year);
                refresh();
            }).catch(function (e) {
                toast(e.message, true);
            });
        };
        qs('#hd-refresh', mask).onclick = function () {
            year = Number(qs('#hd-year', mask).value || year);
            refresh();
        };
        refresh();
    }

    /* ---------------- 管理端：用户 ---------------- */

    var userPage = { page: 1, size: 10, keyword: '', depts: [] };

    function pageUsers() {
        var page = layout('<div class="card"><div class="toolbar">'
            + '<input id="u-kw" placeholder="账号或姓名" value="' + esc(userPage.keyword) + '">'
            + '<button class="btn" id="u-search" type="button">搜索</button>'
            + '<span class="grow"></span>'
            + '<button class="btn gray" id="u-dept" type="button">部门管理</button>'
            + '<button class="btn ghost" id="u-add" type="button">新增用户</button>'
            + '</div><div id="u-list" class="empty">正在加载…</div></div>');
        loadDepts().then(function () {
            return loadUsers(page);
        });
        qs('#u-search', page).onclick = function () {
            userPage.keyword = qs('#u-kw', page).value.trim();
            userPage.page = 1;
            loadUsers(page);
        };
        qs('#u-add', page).onclick = function () {
            openUserModal(null, page);
        };
        qs('#u-dept', page).onclick = function () {
            openDeptModal(page);
        };
    }

    function loadDepts() {
        return api('/api/v1/super/depts').then(function (list) {
            userPage.depts = list || [];
        }).catch(function () {
            userPage.depts = [];
        });
    }

    function deptName(id) {
        for (var i = 0; i < userPage.depts.length; i++) {
            if (String(userPage.depts[i].id) === String(id)) return userPage.depts[i].deptName;
        }
        return '--';
    }

    function loadUsers(page) {
        var url = '/api/v1/super/users?page=' + userPage.page + '&size=' + userPage.size
            + (userPage.keyword ? '&keyword=' + encodeURIComponent(userPage.keyword) : '');
        return api(url).then(function (res) {
            var rows = (res.records || []).map(function (u) {
                var roleTag = u.roleCode === 'SUPER_ADMIN'
                    ? '<span class="tag amber">超级管理员</span>'
                    : (u.roleCode === 'ADMIN' ? '<span class="tag">管理员</span>' : '<span class="tag gray">普通员工</span>');
                var actions = u.roleCode === 'SUPER_ADMIN'
                    ? '<span style="color:#6b7c74">系统内置，受保护</span>'
                    : '<button class="btn gray small" data-edit="' + u.id + '" type="button">编辑</button> '
                    + '<button class="btn ghost small" data-role="' + u.id + '" data-next="'
                    + (u.roleCode === 'ADMIN' ? 'EMPLOYEE' : 'ADMIN') + '" type="button">'
                    + (u.roleCode === 'ADMIN' ? '取消管理员' : '设为管理员') + '</button> '
                    + '<button class="btn danger small" data-del="' + u.id + '" type="button">删除</button>';
                return '<tr><td>' + esc(u.username) + '</td><td>' + esc(u.realName) + '</td>'
                    + '<td>' + esc(deptName(u.deptId)) + '</td>'
                    + '<td>' + roleTag + '</td>'
                    + '<td>' + (u.enabled === 1 ? '<span class="tag">启用</span>' : '<span class="tag red">停用</span>') + '</td>'
                    + '<td>' + fmtTime(u.createdAt) + '</td>'
                    + '<td>' + actions + '</td></tr>';
            }).join('');
            qs('#u-list', page).className = '';
            qs('#u-list', page).innerHTML = '<table class="grid"><thead><tr><th>账号</th><th>姓名</th>'
                + '<th>部门</th><th>角色</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead>'
                + '<tbody>' + (rows || '<tr><td colspan="7" class="empty">暂无数据</td></tr>') + '</tbody></table>'
                + pagerHtml(res.total, userPage.page, userPage.size);
            bindUserActions(page, res.records || []);
            bindPager(page, res.total, userPage, function () {
                loadUsers(page);
            });
        }).catch(function (e) {
            qs('#u-list', page).innerHTML = esc(e.message);
        });
    }

    function bindUserActions(page, records) {
        qsa('[data-role]', page).forEach(function (btn) {
            btn.onclick = function () {
                var id = btn.getAttribute('data-role');
                var next = btn.getAttribute('data-next');
                var text = next === 'ADMIN'
                    ? '确定将该员工设为管理员吗？管理员可以查看员工答题情况。'
                    : '确定取消该用户的管理员身份吗？取消后只能答题和学习。';
                confirmAction(text, function () {
                    api('/api/v1/super/users/' + id + '/role?roleCode=' + next, { method: 'POST' })
                        .then(function () {
                            toast('角色已更新');
                            loadUsers(page);
                        }).catch(function (e) {
                            toast(e.message, true);
                        });
                });
            };
        });
        qsa('[data-edit]', page).forEach(function (btn) {
            btn.onclick = function () {
                var id = btn.getAttribute('data-edit');
                var user = records.filter(function (u) {
                    return String(u.id) === String(id);
                })[0];
                openUserModal(user, page);
            };
        });
        qsa('[data-del]', page).forEach(function (btn) {
            btn.onclick = function () {
                var id = btn.getAttribute('data-del');
                confirmAction('确定删除该用户吗？删除后无法登录。', function () {
                    api('/api/v1/super/users/' + id, { method: 'DELETE' }).then(function () {
                        toast('已删除');
                        loadUsers(page);
                    }).catch(function (e) {
                        toast(e.message, true);
                    });
                });
            };
        });
    }

    function openUserModal(user, page) {
        if (user && user.roleCode === 'SUPER_ADMIN') {
            toast('超级管理员账号由系统内置，不可编辑', true);
            return;
        }
        var editing = !!user;
        var deptOptions = '<option value="">未分配</option>' + userPage.depts.map(function (d) {
            return '<option value="' + d.id + '"' + (user && String(user.deptId) === String(d.id) ? ' selected' : '') + '>'
                + esc(d.deptName) + '</option>';
        }).join('');
        var body = '<div class="row2">'
            + '<div class="field"><label>登录账号</label><input id="um-name" value="' + esc(user ? user.username : '')
            + '"' + (editing ? ' disabled' : '') + '></div>'
            + '<div class="field"><label>姓名</label><input id="um-real" value="' + esc(user ? user.realName : '') + '"></div>'
            + '</div><div class="row2">'
            + '<div class="field"><label>部门</label><select id="um-dept">' + deptOptions + '</select></div>'
            + '<div class="field"><label>角色</label><select id="um-role">'
            + '<option value="EMPLOYEE"' + (!user || user.roleCode !== 'ADMIN' ? ' selected' : '') + '>学员</option>'
            + '<option value="ADMIN"' + (user && user.roleCode === 'ADMIN' ? ' selected' : '') + '>管理员</option>'
            + '</select></div></div><div class="row2">'
            + '<div class="field"><label>' + (editing ? '重置密码（留空则不改）' : '初始密码') + '</label>'
            + '<input id="um-pwd" type="password" placeholder="至少 6 位"></div>'
            + '<div class="field"><label>状态</label><select id="um-enabled">'
            + '<option value="1"' + (!user || user.enabled === 1 ? ' selected' : '') + '>启用</option>'
            + '<option value="0"' + (user && user.enabled === 0 ? ' selected' : '') + '>停用</option>'
            + '</select></div></div>';
        openModal(editing ? '编辑用户' : '新增用户', body, function (b) {
            var payload = {
                username: editing ? user.username : qs('#um-name', b).value.trim(),
                realName: qs('#um-real', b).value.trim(),
                deptId: qs('#um-dept', b).value ? Number(qs('#um-dept', b).value) : null,
                roleCode: qs('#um-role', b).value,
                enabled: Number(qs('#um-enabled', b).value),
                password: qs('#um-pwd', b).value
            };
            if (!payload.realName) throw new Error('请填写姓名');
            if (!editing && !payload.username) throw new Error('请填写登录账号');
            if (editing) {
                return api('/api/v1/super/users/' + user.id, { method: 'PUT', body: payload }).then(function () {
                    toast('已保存');
                    loadUsers(page);
                });
            }
            return api('/api/v1/super/users', { method: 'POST', body: payload }).then(function () {
                toast('已新增');
                loadUsers(page);
            });
        });
    }

    function openDeptModal(page) {
        var mask = openModal('部门管理',
            '<div class="row2"><div class="field"><label>部门名称</label><input id="dm-name"></div>'
            + '<div class="field"><label>排序号</label><input id="dm-sort" type="number" value="0"></div></div>'
            + '<button class="btn" id="dm-add" type="button">新增部门</button>'
            + '<div id="dm-list" style="margin-top:14px">加载中…</div>',
            function () {
                return Promise.resolve();
            }, '关闭');
        function refresh() {
            api('/api/v1/super/depts').then(function (list) {
                userPage.depts = list || [];
                var rows = userPage.depts.map(function (d) {
                    return '<tr><td>' + esc(d.deptName) + '</td><td>' + (d.sortNo || 0) + '</td>'
                        + '<td><button class="btn danger small" data-ddel="' + d.id
                        + '" type="button">删除</button></td></tr>';
                }).join('');
                qs('#dm-list', mask).innerHTML = '<table class="grid"><thead><tr><th>部门</th>'
                    + '<th>排序</th><th>操作</th></tr></thead><tbody>'
                    + (rows || '<tr><td colspan="3" class="empty">暂无部门</td></tr>') + '</tbody></table>';
                qsa('[data-ddel]', mask).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-ddel');
                        confirmAction('确定删除该部门吗？部门下还有用户时不能删除。', function () {
                            api('/api/v1/super/depts/' + id, { method: 'DELETE' }).then(function () {
                                toast('已删除');
                                refresh();
                            }).catch(function (err) {
                                toast(err.message, true);
                            });
                        });
                    };
                });
            }).catch(function (e) {
                qs('#dm-list', mask).innerHTML = esc(e.message);
            });
        }
        qs('#dm-add', mask).onclick = function () {
            var name = qs('#dm-name', mask).value.trim();
            if (!name) {
                toast('请填写部门名称', true);
                return;
            }
            api('/api/v1/super/depts', {
                method: 'POST',
                body: { deptName: name, parentId: 0, sortNo: Number(qs('#dm-sort', mask).value || 0) }
            }).then(function () {
                toast('已新增');
                qs('#dm-name', mask).value = '';
                refresh();
            }).catch(function (e) {
                toast(e.message, true);
            });
        };
        refresh();
    }

    /* ---------------- 通用分页 ---------------- */

    function pagerHtml(total, pageNo, size) {
        var totalPages = Math.max(1, Math.ceil((total || 0) / size));
        return '<div class="pager"><span>共 ' + (total || 0) + ' 条，第 ' + pageNo + ' / ' + totalPages + ' 页</span>'
            + '<button class="btn gray small" data-pg="prev" type="button"' + (pageNo <= 1 ? ' disabled' : '') + '>上一页</button>'
            + '<button class="btn gray small" data-pg="next" type="button"' + (pageNo >= totalPages ? ' disabled' : '') + '>下一页</button></div>';
    }

    function bindPager(root, total, holder, reload) {
        var totalPages = Math.max(1, Math.ceil((total || 0) / holder.size));
        var prev = qs('[data-pg="prev"]', root);
        var next = qs('[data-pg="next"]', root);
        if (prev) {
            prev.onclick = function () {
                if (holder.page > 1) {
                    holder.page--;
                    reload();
                }
            };
        }
        if (next) {
            next.onclick = function () {
                if (holder.page < totalPages) {
                    holder.page++;
                    reload();
                }
            };
        }
    }

    /* ---------------- 管理端：题库 ---------------- */

    var quState = { page: 1, size: 10, categoryId: '', quType: '', keyword: '', categories: [] };

    function pageQuestions() {
        var page = layout('<div class="card"><h3>题库分类</h3><div id="c-list" class="empty">正在加载…</div></div>'
            + '<div class="card"><div class="toolbar">'
            + '<select id="q-cat"><option value="">全部分类</option></select>'
            + '<select id="q-type"><option value="">全部题型</option><option value="1">单选题</option>'
            + '<option value="2">多选题</option><option value="3">判断题</option></select>'
            + '<input id="q-kw" placeholder="题干关键词">'
            + '<button class="btn" id="q-search" type="button">搜索</button><span class="grow"></span>'
            + '<button class="btn gray" id="q-import" type="button">导入题库</button>'
            + '<button class="btn ghost" id="q-add" type="button">新增题目</button></div>'
            + '<div id="q-list" class="empty">正在加载…</div></div>');
        loadCategories(page).then(function () {
            return loadQuestions(page);
        });
        qs('#q-search', page).onclick = function () {
            quState.categoryId = qs('#q-cat', page).value;
            quState.quType = qs('#q-type', page).value;
            quState.keyword = qs('#q-kw', page).value.trim();
            quState.page = 1;
            loadQuestions(page);
        };
        qs('#q-add', page).onclick = function () {
            openQuestionModal(null, page);
        };
        qs('#q-import', page).onclick = function () {
            openImportModal(page);
        };
    }

    function openImportModal(page) {
        var sample = '[{"categoryName":"安全生产","quType":1,"content":"进入施工现场必须佩戴什么？",'
            + '"options":["安全帽","手套","墨镜","耳机"],"answer":"A","analysis":"进入施工现场必须正确佩戴安全帽。"}]';
        var body = '<div class="field"><label>题库 JSON 数组</label>'
            + '<textarea id="im-text" style="width:100%;min-height:220px;font-family:Consolas,monospace;padding:10px;'
            + 'border:1px solid #dbe5e0;border-radius:8px" placeholder="粘贴 JSON 数组，或从文件选择"></textarea></div>'
            + '<div class="row2"><div class="field"><label>从文件读取（.json）</label>'
            + '<input id="im-file" type="file" accept=".json,application/json"></div>'
            + '<div class="field"><label>不知道格式？</label>'
            + '<button class="btn gray small" id="im-sample" type="button">填入示例</button></div></div>'
            + '<p style="color:#6b7c74;line-height:1.8;margin:6px 0 0">字段说明：categoryId 或 categoryName（分类不存在会自动创建）、'
            + 'quType（1 单选 / 2 多选 / 3 判断）、content（题干）、options（选项字符串数组）、'
            + 'answer（正确选项字母，如 A 或 AC）、analysis（解析）。</p>';
        var mask = openModal('批量导入题库', body, function (b) {
            var text = qs('#im-text', b).value.trim();
            if (!text) throw new Error('请粘贴 JSON 或选择文件');
            var items;
            try {
                items = JSON.parse(text);
            } catch (e) {
                throw new Error('JSON 格式不正确：' + e.message);
            }
            if (!Array.isArray(items) || !items.length) throw new Error('请提供非空的 JSON 数组');
            return api('/api/v1/super/questions/import', { method: 'POST', body: items }).then(function (count) {
                toast('成功导入 ' + count + ' 道题目');
                loadCategories(page).then(function () {
                    quState.page = 1;
                    loadQuestions(page);
                });
            });
        }, '开始导入');
        qs('#im-sample', mask).onclick = function () {
            qs('#im-text', mask).value = sample;
        };
        qs('#im-file', mask).onchange = function () {
            var file = this.files && this.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () {
                qs('#im-text', mask).value = String(reader.result || '');
            };
            reader.readAsText(file, 'utf-8');
        };
    }

    function loadCategories(page) {
        return api('/api/v1/super/categories').then(function (list) {
            quState.categories = list || [];
            var chips = quState.categories.map(function (c) {
                return '<span class="tag" style="padding:6px 10px">' + esc(c.categoryName)
                    + ' <a href="javascript:;" data-cedit="' + c.id + '" style="margin-left:6px">改</a>'
                    + ' <a href="javascript:;" data-cdel="' + c.id + '" style="color:#c0392b">删</a></span>';
            }).join('');
            var box = qs('#c-list', page);
            box.className = '';
            box.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">'
                + (chips || '<span style="color:#6b7c74">还没有分类，先新建一个吧</span>')
                + '<button class="btn ghost small" id="c-add" type="button">新增分类</button></div>';
            var sel = qs('#q-cat', page);
            sel.innerHTML = '<option value="">全部分类</option>' + quState.categories.map(function (c) {
                return '<option value="' + c.id + '"' + (String(quState.categoryId) === String(c.id) ? ' selected' : '') + '>'
                    + esc(c.categoryName) + '</option>';
            }).join('');
            qs('#c-add', box).onclick = function () {
                openCategoryModal(null, page);
            };
            qsa('[data-cedit]', box).forEach(function (a) {
                a.onclick = function () {
                    var id = a.getAttribute('data-cedit');
                    openCategoryModal(quState.categories.filter(function (c) {
                        return String(c.id) === String(id);
                    })[0], page);
                };
            });
            qsa('[data-cdel]', box).forEach(function (a) {
                a.onclick = function () {
                    var id = a.getAttribute('data-cdel');
                    confirmAction('删除分类前请先确保分类下没有题目。确定删除吗？', function () {
                        api('/api/v1/super/categories/' + id, { method: 'DELETE' }).then(function () {
                            toast('已删除');
                            loadCategories(page);
                        }).catch(function (e) {
                            toast(e.message, true);
                        });
                    });
                };
            });
        });
    }

    function openCategoryModal(category, page) {
        var editing = !!category;
        var body = '<div class="field"><label>分类名称</label><input id="cm-name" value="'
            + esc(category ? category.categoryName : '') + '"></div>'
            + '<div class="row2"><div class="field"><label>排序号</label><input id="cm-sort" type="number" value="'
            + (category ? category.sortNo : 0) + '"></div>'
            + '<div class="field"><label>备注</label><input id="cm-remark" value="'
            + esc(category ? category.remark : '') + '"></div></div>';
        openModal(editing ? '编辑分类' : '新增分类', body, function (b) {
            var payload = {
                categoryName: qs('#cm-name', b).value.trim(),
                sortNo: Number(qs('#cm-sort', b).value || 0),
                remark: qs('#cm-remark', b).value.trim()
            };
            if (!payload.categoryName) throw new Error('请填写分类名称');
            var url = editing ? '/api/v1/super/categories/' + category.id : '/api/v1/super/categories';
            return api(url, { method: editing ? 'PUT' : 'POST', body: payload }).then(function () {
                toast('已保存');
                loadCategories(page);
            });
        });
    }

    function loadQuestions(page) {
        var url = '/api/v1/super/questions?page=' + quState.page + '&size=' + quState.size
            + (quState.categoryId ? '&categoryId=' + quState.categoryId : '')
            + (quState.quType ? '&quType=' + quState.quType : '')
            + (quState.keyword ? '&keyword=' + encodeURIComponent(quState.keyword) : '');
        return api(url).then(function (res) {
            var rows = (res.records || []).map(function (q) {
                var text = q.content || '';
                if (text.length > 42) text = text.slice(0, 42) + '…';
                return '<tr><td>' + esc(text) + '</td><td>' + esc(q.categoryName || '--') + '</td>'
                    + '<td>' + esc(TYPE_TEXT[q.quType] || q.quType) + '</td>'
                    + '<td>' + ((q.options || []).length) + ' 个</td>'
                    + '<td>' + fmtTime(q.updatedAt) + '</td>'
                    + '<td><button class="btn gray small" data-qedit="' + q.id + '" type="button">编辑</button> '
                    + '<button class="btn danger small" data-qdel="' + q.id + '" type="button">删除</button></td></tr>';
            }).join('');
            var box = qs('#q-list', page);
            box.className = '';
            box.innerHTML = '<table class="grid"><thead><tr><th>题干</th><th>分类</th><th>题型</th>'
                + '<th>选项</th><th>更新时间</th><th>操作</th></tr></thead><tbody>'
                + (rows || '<tr><td colspan="6" class="empty">暂无题目</td></tr>') + '</tbody></table>'
                + pagerHtml(res.total, quState.page, quState.size);
            qsa('[data-qedit]', box).forEach(function (btn) {
                btn.onclick = function () {
                    var id = btn.getAttribute('data-qedit');
                    var q = (res.records || []).filter(function (x) {
                        return String(x.id) === String(id);
                    })[0];
                    openQuestionModal(q, page);
                };
            });
            qsa('[data-qdel]', box).forEach(function (btn) {
                btn.onclick = function () {
                    var id = btn.getAttribute('data-qdel');
                    confirmAction('确定删除该题目吗？', function () {
                        api('/api/v1/super/questions/' + id, { method: 'DELETE' }).then(function () {
                            toast('已删除');
                            loadQuestions(page);
                        }).catch(function (e) {
                            toast(e.message, true);
                        });
                    });
                };
            });
            bindPager(box, res.total, quState, function () {
                loadQuestions(page);
            });
        });
    }

    function optionRowHtml(text, right) {
        return '<div class="opt-row" style="display:flex;gap:8px;align-items:center;margin-bottom:8px">'
            + '<input class="opt-text" style="flex:1;padding:8px 10px;border:1px solid #dbe5e0;border-radius:8px" value="'
            + esc(text || '') + '">'
            + '<label style="white-space:nowrap"><input type="checkbox" class="opt-right"'
            + (right ? ' checked' : '') + '> 正确</label>'
            + '<button class="btn danger small opt-del" type="button">删除</button></div>';
    }

    function openQuestionModal(question, page) {
        var editing = !!question;
        var catOptions = quState.categories.map(function (c) {
            return '<option value="' + c.id + '"'
                + (question && String(question.categoryId) === String(c.id) ? ' selected' : '') + '>'
                + esc(c.categoryName) + '</option>';
        }).join('');
        var optionRows = '';
        if (question && question.options && question.options.length) {
            optionRows = question.options.map(function (o) {
                return optionRowHtml(o.optionText, o.isRight === 1);
            }).join('');
        } else {
            optionRows = optionRowHtml('', false) + optionRowHtml('', false)
                + optionRowHtml('', false) + optionRowHtml('', false);
        }
        var body = '<div class="row2"><div class="field"><label>所属分类</label><select id="qm-cat">'
            + (catOptions || '<option value="">请先建立分类</option>') + '</select></div>'
            + '<div class="field"><label>题型</label><select id="qm-type">'
            + '<option value="1"' + (question && question.quType === 1 ? ' selected' : '') + '>单选题</option>'
            + '<option value="2"' + (question && question.quType === 2 ? ' selected' : '') + '>多选题</option>'
            + '<option value="3"' + (question && question.quType === 3 ? ' selected' : '') + '>判断题</option>'
            + '</select></div></div>'
            + '<div class="field"><label>题干</label><textarea id="qm-content" rows="3">'
            + esc(question ? question.content : '') + '</textarea></div>'
            + '<div class="field"><label>选项（勾选正确项）</label><div id="qm-options">' + optionRows + '</div>'
            + '<button class="btn ghost small" id="qm-addopt" type="button">添加选项</button></div>'
            + '<div class="field"><label>解析（可选）</label><textarea id="qm-ana" rows="2">'
            + esc(question ? question.analysis : '') + '</textarea></div>';

        openModal(editing ? '编辑题目' : '新增题目', body, function (b) {
            var opts = qsa('.opt-row', b).map(function (row) {
                return {
                    optionText: qs('.opt-text', row).value.trim(),
                    isRight: qs('.opt-right', row).checked ? 1 : 0
                };
            }).filter(function (o) {
                return o.optionText;
            });
            var payload = {
                categoryId: qs('#qm-cat', b).value ? Number(qs('#qm-cat', b).value) : null,
                quType: Number(qs('#qm-type', b).value),
                content: qs('#qm-content', b).value.trim(),
                analysis: qs('#qm-ana', b).value.trim(),
                options: opts
            };
            if (!payload.categoryId) throw new Error('请选择分类');
            if (!payload.content) throw new Error('请输入题干');
            if (opts.length < 2) throw new Error('请至少填写两个选项');
            if (payload.quType !== 2 && opts.filter(function (o) { return o.isRight === 1; }).length !== 1) {
                throw new Error('单选题和判断题只能勾选一个正确项');
            }
            if (payload.quType === 2 && opts.filter(function (o) { return o.isRight === 1; }).length < 1) {
                throw new Error('多选题至少要有一个正确项');
            }
            var url = editing ? '/api/v1/super/questions/' + question.id : '/api/v1/super/questions';
            return api(url, { method: editing ? 'PUT' : 'POST', body: payload }).then(function () {
                toast('已保存');
                loadQuestions(page);
            });
        });

        var mask = qs('.mask');
        qs('#qm-addopt', mask).onclick = function () {
            qs('#qm-options', mask).appendChild(h(optionRowHtml('', false)));
            bindOptionRows(mask);
        };
        bindOptionRows(mask);
        qs('#qm-type', mask).onchange = function () {
            if (this.value === '3') {
                qs('#qm-options', mask).innerHTML = optionRowHtml('正确', true) + optionRowHtml('错误', false);
                bindOptionRows(mask);
            }
        };
    }

    function bindOptionRows(root) {
        qsa('.opt-del', root).forEach(function (btn) {
            btn.onclick = function () {
                var row = btn.parentNode;
                if (row.parentNode) row.parentNode.removeChild(row);
            };
        });
    }

    /* ---------------- 管理端：试卷 ---------------- */

    var paperState = { keyword: '', list: [] };

    function pagePapers() {
        var page = layout('<div class="card"><div class="toolbar">'
            + '<input id="p-kw" placeholder="试卷名称" value="' + esc(paperState.keyword) + '">'
            + '<button class="btn" id="p-search" type="button">搜索</button><span class="grow"></span>'
            + '<button class="btn ghost" id="p-random" type="button">随机组卷</button>'
            + '<button class="btn" id="p-add" type="button">手动组卷</button></div>'
            + '<div id="p-list" class="empty">正在加载…</div></div>');
        loadPapers(page);
        qs('#p-search', page).onclick = function () {
            paperState.keyword = qs('#p-kw', page).value.trim();
            loadPapers(page);
        };
        qs('#p-add', page).onclick = function () {
            openPaperModal(page);
        };
        qs('#p-random', page).onclick = function () {
            openRandomPaperModal(page);
        };
    }

    function loadPapers(page) {
        return api('/api/v1/super/papers' + (paperState.keyword ? '?keyword=' + encodeURIComponent(paperState.keyword) : ''))
            .then(function (list) {
                paperState.list = list || [];
                var rows = paperState.list.map(function (p) {
                    return '<tr><td>' + esc(p.title) + '</td><td>' + (p.questionCount || 0) + '</td>'
                        + '<td>' + (p.totalScore || 0) + '</td>'
                        + '<td>' + (p.status === 1 ? '<span class="tag">已发布</span>' : '<span class="tag gray">草稿</span>') + '</td>'
                        + '<td>' + fmtTime(p.createdAt) + '</td>'
                        + '<td><button class="btn gray small" data-pview="' + p.id + '" type="button">查看</button> '
                        + '<button class="btn ghost small" data-pstatus="' + p.id + '" type="button">'
                        + (p.status === 1 ? '设为草稿' : '发布') + '</button> '
                        + '<button class="btn danger small" data-pdel="' + p.id + '" type="button">删除</button></td></tr>';
                }).join('');
                var box = qs('#p-list', page);
                box.className = '';
                box.innerHTML = '<table class="grid"><thead><tr><th>试卷名称</th><th>题目数</th>'
                    + '<th>总分</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead><tbody>'
                    + (rows || '<tr><td colspan="6" class="empty">暂无试卷</td></tr>') + '</tbody></table>';
                qsa('[data-pview]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        viewPaper(btn.getAttribute('data-pview'));
                    };
                });
                qsa('[data-pstatus]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-pstatus');
                        var p = paperState.list.filter(function (x) {
                            return String(x.id) === String(id);
                        })[0];
                        var next = p && p.status === 1 ? 0 : 1;
                        api('/api/v1/super/papers/' + id + '/status?status=' + next, { method: 'POST' })
                            .then(function () {
                                toast('已更新');
                                loadPapers(page);
                            }).catch(function (e) {
                                toast(e.message, true);
                            });
                    };
                });
                qsa('[data-pdel]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-pdel');
                        confirmAction('确定删除该试卷吗？', function () {
                            api('/api/v1/super/papers/' + id, { method: 'DELETE' }).then(function () {
                                toast('已删除');
                                loadPapers(page);
                            }).catch(function (e) {
                                toast(e.message, true);
                            });
                        });
                    };
                });
            });
    }

    function viewPaper(id) {
        api('/api/v1/super/papers/' + id).then(function (detail) {
            var items = (detail.questions || []).map(function (q, i) {
                var opts = (q.options || []).map(function (o, oi) {
                    return '<div>' + LETTERS.charAt(oi) + '. ' + esc(o.optionText)
                        + (o.isRight === 1 ? ' <span class="ok-text">（正确）</span>' : '') + '</div>';
                }).join('');
                return '<div class="q-item"><div class="q-title"><span class="idx">' + (i + 1) + '.</span>'
                    + esc(q.content) + ' <span class="tag gray">' + (q.score || 0) + ' 分</span></div>'
                    + '<div style="line-height:1.9;font-size:13px">' + opts + '</div></div>';
            }).join('');
            openModal('试卷详情：' + (detail.paper ? detail.paper.title : ''),
                '<p style="color:#6b7c74;margin-top:0">共 ' + ((detail.questions || []).length) + ' 题，总分 '
                + (detail.paper ? detail.paper.totalScore : 0) + ' 分</p>' + (items || '<div class="empty">暂无题目</div>'),
                function () { }, '关闭');
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    function openPaperModal(page) {
        api('/api/v1/super/questions?page=1&size=300').then(function (res) {
            var rows = (res.records || []).map(function (q) {
                var text = q.content || '';
                if (text.length > 40) text = text.slice(0, 40) + '…';
                return '<tr><td style="width:36px"><input type="checkbox" class="pk-check" value="' + q.id + '"></td>'
                    + '<td>' + esc(text) + '</td><td>' + esc(TYPE_TEXT[q.quType] || '') + '</td>'
                    + '<td style="width:90px"><input class="pk-score" type="number" value="5" min="1"'
                    + ' style="width:70px;padding:4px 6px;border:1px solid #dbe5e0;border-radius:6px"></td></tr>';
            }).join('');
            var body = '<div class="field"><label>试卷名称</label><input id="pm-title"></div>'
                + '<div class="field"><label>说明</label><input id="pm-desc"></div>'
                + '<div class="field"><label>选择题目（勾选后填写分值）</label>'
                + '<div style="max-height:300px;overflow:auto;border:1px solid #dbe5e0;border-radius:8px">'
                + '<table class="grid"><thead><tr><th></th><th>题干</th><th>题型</th><th>分值</th></tr></thead><tbody>'
                + (rows || '<tr><td colspan="4" class="empty">题库还没有题目</td></tr>') + '</tbody></table></div></div>';
            openModal('手动组卷', body, function (b) {
                var items = [];
                qsa('.pk-check', b).forEach(function (chk) {
                    if (chk.checked) {
                        var row = chk.closest('tr');
                        items.push({
                            questionId: Number(chk.value),
                            score: Number(qs('.pk-score', row).value || 5)
                        });
                    }
                });
                var title = qs('#pm-title', b).value.trim();
                if (!title) throw new Error('请填写试卷名称');
                if (!items.length) throw new Error('请至少选择一道题目');
                return api('/api/v1/super/papers', {
                    method: 'POST',
                    body: { title: title, description: qs('#pm-desc', b).value.trim(), questions: items }
                }).then(function () {
                    toast('试卷已创建');
                    loadPapers(page);
                });
            });
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    function openRandomPaperModal(page) {
        api('/api/v1/super/categories').then(function (list) {
            var catOptions = '<option value="">全部题库</option>' + (list || []).map(function (c) {
                return '<option value="' + c.id + '">' + esc(c.categoryName) + '</option>';
            }).join('');
            var body = '<div class="field"><label>试卷名称</label><input id="rm-title"></div>'
                + '<div class="field"><label>说明</label><input id="rm-desc"></div>'
                + '<div class="row2"><div class="field"><label>抽题范围</label><select id="rm-cat">'
                + catOptions + '</select></div>'
                + '<div class="field"><label>抽题数量</label><input id="rm-count" type="number" value="10" min="1"></div></div>'
                + '<div class="field"><label>每题分值</label><input id="rm-score" type="number" value="10" min="1"></div>';
            openModal('随机组卷', body, function (b) {
                var title = qs('#rm-title', b).value.trim();
                if (!title) throw new Error('请填写试卷名称');
                return api('/api/v1/super/papers/random', {
                    method: 'POST',
                    body: {
                        title: title,
                        description: qs('#rm-desc', b).value.trim(),
                        categoryId: qs('#rm-cat', b).value ? Number(qs('#rm-cat', b).value) : null,
                        count: Number(qs('#rm-count', b).value || 10),
                        scorePerQuestion: Number(qs('#rm-score', b).value || 10)
                    }
                }).then(function () {
                    toast('试卷已生成');
                    loadPapers(page);
                });
            });
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    /* ---------------- 管理端：考试 ---------------- */

    var examState = { keyword: '', list: [], papers: [] };

    function pageExams() {
        var page = layout('<div class="card"><div class="toolbar">'
            + '<input id="e-kw" placeholder="考试名称" value="' + esc(examState.keyword) + '">'
            + '<button class="btn" id="e-search" type="button">搜索</button><span class="grow"></span>'
            + '<button class="btn" id="e-add" type="button">新增考试</button></div>'
            + '<div id="e-list" class="empty">正在加载…</div></div>');
        loadExams(page);
        qs('#e-search', page).onclick = function () {
            examState.keyword = qs('#e-kw', page).value.trim();
            loadExams(page);
        };
        qs('#e-add', page).onclick = function () {
            openExamModal(page);
        };
    }

    function loadExams(page) {
        return api('/api/v1/super/exams' + (examState.keyword ? '?keyword=' + encodeURIComponent(examState.keyword) : ''))
            .then(function (list) {
                examState.list = list || [];
                var rows = examState.list.map(function (e) {
                    return '<tr><td>' + esc(e.title) + '</td><td>' + esc(e.paperTitle || '--') + '</td>'
                        + '<td>' + fmtTime(e.startAt) + '<br>' + fmtTime(e.endAt) + '</td>'
                        + '<td>' + (e.durationMinutes || 0) + ' 分钟</td>'
                        + '<td>' + (e.passScore || 0) + '</td><td>' + (e.maxAttempts || 0) + '</td>'
                        + '<td>' + (e.published === 1 ? '<span class="tag">已发布</span>' : '<span class="tag gray">未发布</span>') + '</td>'
                        + '<td><button class="btn gray small" data-eedit="' + e.id + '" type="button">编辑</button> '
                        + '<button class="btn ghost small" data-epub="' + e.id + '" type="button">'
                        + (e.published === 1 ? '取消发布' : '发布') + '</button> '
                        + '<button class="btn gray small" data-erec="' + e.id + '" type="button">成绩</button> '
                        + '<button class="btn danger small" data-edel="' + e.id + '" type="button">删除</button></td></tr>';
                }).join('');
                var box = qs('#e-list', page);
                box.className = '';
                box.innerHTML = '<table class="grid"><thead><tr><th>考试名称</th><th>试卷</th><th>起止时间</th>'
                    + '<th>时长</th><th>及格分</th><th>次数</th><th>状态</th><th>操作</th></tr></thead><tbody>'
                    + (rows || '<tr><td colspan="8" class="empty">暂无考试</td></tr>') + '</tbody></table>';
                qsa('[data-epub]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-epub');
                        var e = examState.list.filter(function (x) {
                            return String(x.id) === String(id);
                        })[0];
                        var next = e && e.published === 1 ? 0 : 1;
                        api('/api/v1/super/exams/' + id + '/publish?published=' + next, { method: 'POST' })
                            .then(function () {
                                toast('已更新');
                                loadExams(page);
                            }).catch(function (err) {
                                toast(err.message, true);
                            });
                    };
                });
                qsa('[data-eedit]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-eedit');
                        var exam = examState.list.filter(function (x) {
                            return String(x.id) === String(id);
                        })[0];
                        openExamModal(page, exam);
                    };
                });
                qsa('[data-erec]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        viewExamRecords(btn.getAttribute('data-erec'));
                    };
                });
                qsa('[data-edel]', box).forEach(function (btn) {
                    btn.onclick = function () {
                        var id = btn.getAttribute('data-edel');
                        confirmAction('确定删除该考试吗？', function () {
                            api('/api/v1/super/exams/' + id, { method: 'DELETE' }).then(function () {
                                toast('已删除');
                                loadExams(page);
                            }).catch(function (err) {
                                toast(err.message, true);
                            });
                        });
                    };
                });
            });
    }

    function openExamModal(page, exam) {
        var editing = !!exam;
        api('/api/v1/super/papers').then(function (papers) {
            examState.papers = papers || [];
            if (!examState.papers.length) {
                toast('请先在试卷管理中创建试卷', true);
                return;
            }
            var now = new Date();
            var defStart = new Date(now.getTime() + 5 * 60000);
            var defEnd = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
            function dt(d) {
                var p = function (n) { return (n < 10 ? '0' : '') + n; };
                return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
                    + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
            }
            function fromApi(v) {
                return v ? String(v).replace(' ', 'T').slice(0, 16) : '';
            }
            var paperOptions = examState.papers.map(function (p) {
                return '<option value="' + p.id + '"'
                    + (exam && String(exam.paperId) === String(p.id) ? ' selected' : '') + '>'
                    + esc(p.title) + '（' + (p.questionCount || 0)
                    + ' 题 / ' + (p.totalScore || 0) + ' 分）</option>';
            }).join('');
            var body = '<div class="field"><label>考试名称</label><input id="em-title" value="'
                + esc(exam ? exam.title : '') + '"></div>'
                + '<div class="field"><label>使用试卷</label><select id="em-paper">' + paperOptions + '</select></div>'
                + '<div class="row2"><div class="field"><label>开始时间</label>'
                + '<input id="em-start" type="datetime-local" value="'
                + (exam ? fromApi(exam.startAt) : dt(defStart)) + '"></div>'
                + '<div class="field"><label>结束时间</label>'
                + '<input id="em-end" type="datetime-local" value="'
                + (exam ? fromApi(exam.endAt) : dt(defEnd)) + '"></div></div>'
                + '<div class="row2"><div class="field"><label>答题时长（分钟）</label>'
                + '<input id="em-duration" type="number" value="' + (exam ? (exam.durationMinutes || 60) : 60) + '"></div>'
                + '<div class="field"><label>及格分</label><input id="em-pass" type="number" value="'
                + (exam ? (exam.passScore || 60) : 60) + '"></div></div>'
                + '<div class="row2"><div class="field"><label>允许作答次数</label>'
                + '<input id="em-attempts" type="number" value="' + (exam ? (exam.maxAttempts || 1) : 1)
                + '" min="1"></div>'
                + '<div class="field"><label>发布状态</label><select id="em-pub">'
                + '<option value="1"' + (!exam || exam.published === 1 ? ' selected' : '') + '>已发布，学员可见</option>'
                + '<option value="0"' + (exam && exam.published !== 1 ? ' selected' : '') + '>未发布</option></select></div></div>';
            openModal(editing ? '编辑考试' : '新增考试', body, function (b) {
                var title = qs('#em-title', b).value.trim();
                if (!title) throw new Error('请填写考试名称');
                var payload = {
                    paperId: Number(qs('#em-paper', b).value),
                    title: title,
                    startAt: toApiTime(qs('#em-start', b).value),
                    endAt: toApiTime(qs('#em-end', b).value),
                    durationMinutes: Number(qs('#em-duration', b).value || 60),
                    passScore: Number(qs('#em-pass', b).value || 60),
                    maxAttempts: Number(qs('#em-attempts', b).value || 1),
                    published: Number(qs('#em-pub', b).value)
                };
                return api(editing ? '/api/v1/super/exams/' + exam.id : '/api/v1/super/exams',
                    { method: editing ? 'PUT' : 'POST', body: payload }).then(function () {
                    toast(editing ? '考试已更新' : '考试已创建');
                    loadExams(page);
                });
            });
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    function viewExamRecords(examId) {
        api('/api/v1/admin/exams/' + examId + '/records').then(function (list) {
            var rows = (list || []).map(function (r) {
                return '<tr><td>' + esc(r.userName || '--') + '</td><td>' + (r.attemptNo || 1) + '</td>'
                    + '<td>' + (r.score || 0) + ' / ' + (r.totalScore || 0) + '</td>'
                    + '<td>' + (r.status === 1 ? (r.score >= (r.passScore || 60)
                        ? '<span class="tag">及格</span>' : '<span class="tag red">不及格</span>')
                        : '<span class="tag amber">进行中</span>') + '</td>'
                    + '<td>' + Math.round((r.costSeconds || 0) / 60) + ' 分钟</td>'
                    + '<td>' + fmtTime(r.submittedAt) + '</td>'
                    + '<td><button class="btn gray small" data-rview="' + r.id + '" type="button">详情</button></td></tr>';
            }).join('');
            openModal('考试成绩', '<table class="grid"><thead><tr><th>考生</th><th>次数</th><th>得分</th>'
                + '<th>结果</th><th>用时</th><th>交卷时间</th><th>操作</th></tr></thead><tbody>'
                + (rows || '<tr><td colspan="7" class="empty">还没有人作答</td></tr>') + '</tbody></table>',
                function () { }, '关闭');
            var mask = qs('.mask');
            qsa('[data-rview]', mask).forEach(function (btn) {
                btn.onclick = function () {
                    showRecordDetail(btn.getAttribute('data-rview'), true);
                };
            });
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    /* ---------------- 学员：每日练习 ---------------- */

    function pageStudentDaily() {
        var page = layout('<div id="sd-today" class="empty">正在加载…</div>'
            + '<div class="card"><h3>最近练习记录</h3><div id="sd-history" class="empty">正在加载…</div></div>');
        loadDailyToday(page);
        loadDailyHistory(page);
    }

    function loadDailyToday(page) {
        api('/api/v1/student/daily-practice/today').then(function (p) {
            var box = qs('#sd-today', page);
            box.className = '';
            if (!p) {
                box.innerHTML = '<div class="card"><h3>今日无需强制练习</h3>'
                    + '<p style="color:#6b7c74;line-height:1.9">今天是节假日或休息日，不安排强制练习。'
                    + '仍可到「错题本」反复练习自己的错题，或参加「我的考试」中的其他考试。</p></div>';
                return;
            }
            var done = !!p.completed;
            var tag = done ? '<span class="tag">今日已完成</span>'
                : (p.status === 'MISSED' ? '<span class="tag red">未完成</span>'
                    : '<span class="tag amber">今日必练 · 待完成</span>');
            box.innerHTML = '<div class="card"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">'
                + '<h3 style="margin:0">' + esc(p.title) + '</h3>' + tag + '</div>'
                + '<p style="color:#6b7c74;line-height:2;margin:10px 0">'
                + '练习日期：' + esc(p.practiceDate) + '　题量：' + (p.questionCount || 0) + ' 题'
                + '　总分：' + (p.totalScore || 0) + ' 分　时长：' + (p.durationMinutes || 0) + ' 分钟'
                + '　及格分：' + (p.passScore || 0) + '<br>'
                + '已练习 ' + (p.attemptCount || 0) + ' 次　最好成绩：' + (done ? (p.bestScore || 0) + ' 分' : '--') + '<br>'
                + '交卷后立即展示标准答案与专业解析，答错题目自动归入个人错题库，可反复练习。</p>'
                + '<div style="display:flex;gap:12px;flex-wrap:wrap">'
                + '<button class="btn" id="sd-start" type="button">' + (done ? '再练一次' : '开始练习') + '</button>'
                + (p.lastRecordId ? '<button class="btn gray" id="sd-view" type="button">查看最近解析</button>' : '')
                + '</div></div>';
            qs('#sd-start', box).onclick = function () {
                startExam(p.examId, this);
            };
            if (p.lastRecordId) {
                qs('#sd-view', box).onclick = function () {
                    showRecordDetail(p.lastRecordId, false);
                };
            }
        }).catch(function (e) {
            qs('#sd-today', page).innerHTML = '<div class="card"><div class="empty">' + esc(e.message) + '</div></div>';
        });
    }

    function loadDailyHistory(page) {
        api('/api/v1/student/daily-practice/history?days=30').then(function (list) {
            var box = qs('#sd-history', page);
            box.className = '';
            if (!list || !list.length) {
                box.innerHTML = '<div class="empty">最近 30 天还没有练习记录</div>';
                return;
            }
            var rows = list.map(function (p) {
                var statusTag = p.status === 'DONE' ? '<span class="tag">已完成</span>'
                    : (p.status === 'MISSED' ? '<span class="tag red">未完成</span>'
                        : '<span class="tag amber">待完成</span>');
                var today = String(p.practiceDate) === todayStr();
                return '<tr><td>' + esc(p.practiceDate) + '</td><td>' + esc(p.title) + '</td>'
                    + '<td>' + (p.questionCount || 0) + ' 题</td>'
                    + '<td>' + (p.attemptCount || 0) + '</td>'
                    + '<td>' + (p.completed ? (p.bestScore || 0) : '--') + '</td>'
                    + '<td>' + statusTag + '</td><td>'
                    + (p.lastRecordId ? '<button class="btn gray small" data-dv="' + p.lastRecordId + '" type="button">查看解析</button> ' : '')
                    + (today ? '<button class="btn small" data-ds="' + p.examId + '" type="button">再练</button>' : '')
                    + '</td></tr>';
            }).join('');
            box.innerHTML = '<table class="grid"><thead><tr><th>日期</th><th>练习</th><th>题量</th>'
                + '<th>练习次数</th><th>最好成绩</th><th>状态</th><th>操作</th></tr></thead><tbody>'
                + rows + '</tbody></table>';
            qsa('[data-dv]', box).forEach(function (btn) {
                btn.onclick = function () {
                    showRecordDetail(btn.getAttribute('data-dv'), false);
                };
            });
            qsa('[data-ds]', box).forEach(function (btn) {
                btn.onclick = function () {
                    startExam(btn.getAttribute('data-ds'), btn);
                };
            });
        }).catch(function (e) {
            qs('#sd-history', page).innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    }

    /* ---------------- 学员：我的考试 ---------------- */

    function pageStudentExams() {
        var page = layout('<div id="s-stats" class="stats"></div>'
            + '<div class="card"><h3>可参加的考试</h3><div id="s-exams" class="list-cards">'
            + '<div class="empty">正在加载…</div></div></div>');
        api('/api/v1/student/stat').then(function (s) {
            qs('#s-stats', page).innerHTML = statBox(s.examCount, '参加考试')
                + statBox(s.recordCount, '完成次数')
                + statBox(s.avgScore, '平均分')
                + statBox(s.bestScore, '最高分')
                + statBox(s.passCount, '及格次数')
                + statBox(s.wrongCount, '错题数');
        }).catch(function () { });
        loadStudentExams(page);
    }

    function loadStudentExams(page) {
        api('/api/v1/student/exams').then(function (list) {
            var box = qs('#s-exams', page);
            if (!list || !list.length) {
                box.innerHTML = '<div class="empty">暂时没有可参加的考试</div>';
                return;
            }
            box.innerHTML = list.map(function (e) {
                var started = new Date(String(e.startAt).replace(' ', 'T')).getTime() <= Date.now();
                return '<div class="exam-card"><h4>' + esc(e.title) + '</h4>'
                    + '<div class="meta">时间：' + fmtTime(e.startAt) + ' 至 ' + fmtTime(e.endAt) + '<br>'
                    + '时长：' + (e.durationMinutes || 0) + ' 分钟　及格分：' + (e.passScore || 0) + '<br>'
                    + '题目：' + (e.questionCount || 0) + ' 题　总分：' + (e.totalScore || 0) + ' 分</div>'
                    + '<div class="act"><button class="btn" data-start="' + e.id + '" type="button"'
                    + (started ? '' : ' disabled') + '>' + (started ? '开始考试' : '尚未开始') + '</button></div></div>';
            }).join('');
            qsa('[data-start]', box).forEach(function (btn) {
                btn.onclick = function () {
                    startExam(btn.getAttribute('data-start'), btn);
                };
            });
        }).catch(function (e) {
            qs('#s-exams', page).innerHTML = '<div class="empty">' + esc(e.message) + '</div>';
        });
    }

    function startExam(examId, btn) {
        if (btn) btn.disabled = true;
        api('/api/v1/student/exams/' + examId + '/start', { method: 'POST' }).then(function (data) {
            examSession = { result: data, picked: {}, remain: data.remainSeconds || 0 };
            (data.savedAnswers || []).forEach(function (a) {
                if (a.answerText) {
                    examSession.picked[a.questionId] = String(a.answerText).split(',');
                }
            });
            renderAnswering();
        }).catch(function (e) {
            toast(e.message, true);
            if (btn) btn.disabled = false;
        });
    }

    /* ---------------- 答题页 ---------------- */

    function renderAnswering() {
        var data = examSession.result;
        var items = data.questions || [];
        var html = items.map(function (q, i) {
            var multi = q.quType === 2;
            var opts = (q.options || []).map(function (o, oi) {
                return '<label class="opt"><input type="' + (multi ? 'checkbox' : 'radio')
                    + '" name="q' + q.id + '" value="' + o.id + '">'
                    + '<span><span class="letter">' + LETTERS.charAt(oi) + '.</span> '
                    + esc(o.optionText) + '</span></label>';
            }).join('');
            return '<div class="q-item" data-qid="' + q.id + '"><div class="q-title">'
                + '<span class="idx">' + (i + 1) + '.</span>' + esc(q.content)
                + ' <span class="tag gray">' + (TYPE_TEXT[q.quType] || '') + '</span>'
                + ' <span class="tag gray">' + (q.score || 0) + ' 分</span></div>'
                + '<div class="opts">' + opts + '</div></div>';
        }).join('');

        app().innerHTML = '<div class="content" style="max-width:920px;margin:0 auto">'
            + '<div class="exam-head"><div><strong>' + esc(data.examTitle) + '</strong>'
            + (data.dailyFlag === 1 ? ' <span class="tag amber">每日练习</span>' : '')
            + '<div style="font-size:12px;color:#6b7c74;margin-top:4px">共 ' + (data.totalCount || 0)
            + ' 题，总分 ' + (data.totalScore || 0) + ' 分</div></div>'
            + '<div style="display:flex;align-items:center;gap:16px"><span>剩余时间</span>'
            + '<span class="timer" id="tk-timer">--:--</span>'
            + '<button class="btn" id="tk-submit" type="button">交卷</button></div></div>'
            + '<div style="color:#6b7c74;font-size:13px;margin:0 0 14px">提示：多选题需全部选对才得分；倒计时结束时系统会自动交卷。</div>'
            + html + '<div style="margin:20px 0 40px;text-align:center">'
            + '<button class="btn" id="tk-submit2" type="button" style="padding:12px 40px">确认交卷</button></div></div>';

        // 恢复已选答案
        qsa('.q-item').forEach(function (item) {
            var qid = item.getAttribute('data-qid');
            var picked = examSession.picked[qid] || [];
            qsa('input', item).forEach(function (input) {
                if (picked.indexOf(input.value) >= 0) {
                    input.checked = true;
                    input.closest('.opt').classList.add('checked');
                }
                input.onchange = function () {
                    var row = input.closest('.opt');
                    if (input.type === 'radio') {
                        qsa('.opt', item).forEach(function (n) {
                            n.classList.remove('checked');
                        });
                        row.classList.add('checked');
                    } else {
                        row.classList.toggle('checked', input.checked);
                    }
                };
            });
        });

        qs('#tk-submit').onclick = confirmSubmit;
        qs('#tk-submit2').onclick = confirmSubmit;
        startTimer();
    }

    function collectAnswers() {
        var answers = [];
        qsa('.q-item').forEach(function (item) {
            var qid = Number(item.getAttribute('data-qid'));
            var picked = qsa('input:checked', item).map(function (i) {
                return i.value;
            });
            answers.push({ questionId: qid, answerText: picked.join(',') });
        });
        return answers;
    }

    function startTimer() {
        if (timerHandle) clearInterval(timerHandle);
        var el = qs('#tk-timer');
        function tick() {
            if (!examSession) return;
            var remain = examSession.remain;
            if (remain <= 0) {
                clearInterval(timerHandle);
                timerHandle = null;
                toast('时间到，系统自动交卷');
                doSubmit();
                return;
            }
            remain--;
            examSession.remain = remain;
            if (el) {
                var m = Math.floor(remain / 60);
                var s = remain % 60;
                el.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
                el.classList.toggle('low', remain < 300);
            }
        }
        tick();
        timerHandle = setInterval(tick, 1000);
    }

    function confirmSubmit() {
        var total = qsa('.q-item').length;
        var answered = qsa('.q-item').filter(function (item) {
            return qsa('input:checked', item).length > 0;
        }).length;
        confirmAction('已作答 ' + answered + ' / ' + total + ' 题，确定交卷吗？交卷后不能修改。', doSubmit);
    }

    function doSubmit() {
        if (!examSession) return;
        var recordId = examSession.result.recordId;
        var answers = collectAnswers();
        if (timerHandle) {
            clearInterval(timerHandle);
            timerHandle = null;
        }
        api('/api/v1/student/records/' + recordId + '/submit', {
            method: 'POST',
            body: { answers: answers }
        }).then(function (row) {
            examSession = null;
            // 每日练习交卷后立即返回标准答案与解析
            if (row && row.answers) {
                renderPracticeDetail(row);
                return;
            }
            renderExamResult(row);
        }).catch(function (e) {
            toast(e.message, true);
            startTimer();
        });
    }

    function renderExamResult(row) {
        var pass = (row.score || 0) >= (row.passScore || 60);
        app().innerHTML = '<div class="content" style="max-width:640px;margin:40px auto">'
            + '<div class="card" style="text-align:center">'
            + '<h3 style="font-size:16px">' + esc(row.examTitle || '考试结果') + '</h3>'
            + '<div class="score-big">' + (row.score || 0) + '</div>'
            + '<div style="color:#6b7c74">得分 / 总分 ' + (row.totalScore || 0) + '</div>'
            + '<p style="margin:16px 0">' + (pass ? '<span class="tag">已及格</span>' : '<span class="tag red">未及格</span>')
            + '　答对 ' + (row.correctCount || 0) + ' / ' + (row.totalCount || 0) + ' 题'
            + '　用时 ' + Math.max(1, Math.round((row.costSeconds || 0) / 60)) + ' 分钟</p>'
            + '<div style="display:flex;gap:12px;justify-content:center;margin-top:8px">'
            + '<button class="btn" id="rs-view" type="button">查看解析</button>'
            + '<button class="btn gray" id="rs-back" type="button">返回我的成绩</button></div></div></div>';
        qs('#rs-view').onclick = function () {
            showRecordDetail(row.id, false);
        };
        qs('#rs-back').onclick = function () {
            go('#/student/records');
        };
    }

    /* 每日练习交卷后：成绩 + 标准答案 + 专业解析，一页展示 */
    function renderPracticeDetail(detail) {
        var r = detail.record || {};
        var pass = (r.score || 0) >= (r.passScore || 60);
        app().innerHTML = '<div class="content" style="max-width:920px;margin:0 auto">'
            + '<div class="card"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">'
            + '<h3 style="margin:0">' + esc(r.examTitle || '每日练习') + '</h3>'
            + '<span class="tag">交卷完成</span>'
            + (pass ? '<span class="tag">及格</span>' : '<span class="tag red">未及格</span>') + '</div>'
            + '<div style="display:flex;align-items:baseline;gap:10px;margin:14px 0 6px">'
            + '<span style="font-size:30px;font-weight:700;color:#16794f">' + (r.score || 0) + '</span>'
            + '<span style="color:#6b7c74">分 / 总分 ' + (r.totalScore || 0) + ' 分　答对 '
            + (r.correctCount || 0) + ' / ' + (r.totalCount || 0) + ' 题</span></div>'
            + detailItemsHtml(detail)
            + '<div style="display:flex;gap:12px;flex-wrap:wrap;margin:18px 0 6px">'
            + '<button class="btn" id="pd-again" type="button">再练一次</button>'
            + '<button class="btn gray" id="pd-wrong" type="button">去错题本</button>'
            + '<button class="btn gray" id="pd-back" type="button">返回每日练习</button></div></div></div>';
        qs('#pd-again').onclick = function () {
            if (r.examId) startExam(r.examId, this);
        };
        qs('#pd-wrong').onclick = function () {
            go('#/student/wrong');
        };
        qs('#pd-back').onclick = function () {
            go('#/student/daily');
        };
    }

    /* ---------------- 学员：我的成绩 ---------------- */

    function pageStudentRecords() {
        var page = layout('<div class="card"><div id="r-list" class="empty">正在加载…</div></div>');
        api('/api/v1/student/records').then(function (list) {
            var rows = (list || []).map(function (r) {
                var done = r.status === 1;
                var pass = (r.score || 0) >= (r.passScore || 60);
                return '<tr><td>' + esc(r.examTitle || '--') + '</td><td>' + (r.attemptNo || 1) + '</td>'
                    + '<td>' + (r.score || 0) + ' / ' + (r.totalScore || 0) + '</td>'
                    + '<td>' + (done ? (pass ? '<span class="tag">及格</span>' : '<span class="tag red">不及格</span>')
                        : '<span class="tag amber">进行中</span>') + '</td>'
                    + '<td>' + Math.round((r.costSeconds || 0) / 60) + ' 分钟</td>'
                    + '<td>' + fmtTime(r.submittedAt) + '</td>'
                    + '<td>' + (done ? '<button class="btn gray small" data-rv="' + r.id
                        + '" type="button">查看解析</button>' : '--') + '</td></tr>';
            }).join('');
            var box = qs('#r-list', page);
            box.className = '';
            box.innerHTML = '<table class="grid"><thead><tr><th>考试</th><th>次数</th><th>得分</th>'
                + '<th>结果</th><th>用时</th><th>交卷时间</th><th>操作</th></tr></thead><tbody>'
                + (rows || '<tr><td colspan="7" class="empty">还没有考试记录</td></tr>') + '</tbody></table>';
            qsa('[data-rv]', box).forEach(function (btn) {
                btn.onclick = function () {
                    showRecordDetail(btn.getAttribute('data-rv'), false);
                };
            });
        }).catch(function (e) {
            qs('#r-list', page).innerHTML = esc(e.message);
        });
    }

    function showRecordDetail(recordId, admin) {
        var url = admin ? '/api/v1/admin/records/' + recordId : '/api/v1/student/records/' + recordId;
        api(url).then(function (detail) {
            var r = detail.record || {};
            openModal('成绩详情：' + esc(r.examTitle || ''),
                detailItemsHtml(detail), function () { }, '关闭');
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    /** 成绩详情：题目、选项、我的答案、标准答案与专业解析 */
    function detailItemsHtml(detail) {
        var r = detail.record || {};
        var items = (detail.answers || []).map(function (a, i) {
            var opts = (a.options || []).map(function (o, oi) {
                var mark = o.isRight === 1 ? ' <span class="ok-text">√</span>' : '';
                return '<div>' + LETTERS.charAt(oi) + '. ' + esc(o.optionText) + mark + '</div>';
            }).join('');
            return '<div class="q-item"><div class="q-title"><span class="idx">' + (i + 1) + '.</span>'
                + esc(a.content) + ' <span class="tag gray">' + (TYPE_TEXT[a.quType] || '') + '</span>'
                + (a.isCorrect === 1 ? ' <span class="tag">正确</span>' : ' <span class="tag red">错误</span>') + '</div>'
                + '<div style="line-height:1.9;font-size:13px">' + opts + '</div>'
                + '<div class="answer-line">我的答案：' + (a.isCorrect === 1
                    ? '<span class="ok-text">' + esc(a.myAnswer || '未作答') + '</span>'
                    : '<span class="bad-text">' + esc(a.myAnswer || '未作答') + '</span>')
                + '　标准答案：<span class="ok-text">' + esc(a.rightAnswer) + '</span>'
                + '　得分：' + (a.score || 0) + ' / ' + (a.fullScore || 0) + '</div>'
                + (a.analysis ? '<div class="analysis">专业解析：' + esc(a.analysis) + '</div>' : '') + '</div>';
        }).join('');
        return '<p style="margin-top:0">得分 <strong style="color:#16794f;font-size:18px">'
            + (r.score || 0) + '</strong> / ' + (r.totalScore || 0)
            + '　答对 ' + (r.correctCount || 0) + ' / ' + (r.totalCount || 0) + ' 题</p>'
            + (items || '<div class="empty">暂无作答明细</div>');
    }

    /* ---------------- 学员：错题本 ---------------- */

    function pageWrongBook() {
        var page = layout('<div class="card"><div class="toolbar"><h3 style="margin:0">我的错题本</h3>'
            + '<span class="grow"></span>'
            + '<button class="btn" id="wb-practice" type="button">错题重练</button></div>'
            + '<div id="wb-list" class="empty">正在加载…</div></div>');
        qs('#wb-practice', page).onclick = function () {
            startWrongPractice();
        };
        api('/api/v1/student/wrong-book').then(function (list) {
            var box = qs('#wb-list', page);
            box.className = '';
            if (!list || !list.length) {
                box.innerHTML = '<div class="empty">还没有错题，继续加油</div>';
                return;
            }
            box.innerHTML = '<div style="margin-bottom:12px;color:#6b7c74;font-size:13px">共 '
                + list.length + ' 道错题，建议重点复习。</div>' + list.map(function (w) {
                    var opts = (w.options || []).map(function (o, oi) {
                        return '<div>' + LETTERS.charAt(oi) + '. ' + esc(o.optionText)
                            + (o.isRight === 1 ? ' <span class="ok-text">√</span>' : '') + '</div>';
                    }).join('');
                    return '<div class="q-item"><div class="q-title">' + esc(w.content)
                        + ' <span class="tag gray">' + (TYPE_TEXT[w.quType] || '') + '</span>'
                        + ' <span class="tag red">错过 ' + (w.wrongTimes || 1) + ' 次</span>'
                        + ' <span class="tag gray">' + esc(w.categoryName || '') + '</span></div>'
                        + '<div style="line-height:1.9;font-size:13px">' + opts + '</div>'
                        + (w.analysis ? '<div class="analysis">解析：' + esc(w.analysis) + '</div>' : '')
                        + '<div style="margin-top:10px"><button class="btn gray small" data-wdel="' + w.id
                        + '" type="button">移出错题本</button></div></div>';
                }).join('');
            qsa('[data-wdel]', box).forEach(function (btn) {
                btn.onclick = function () {
                    var id = btn.getAttribute('data-wdel');
                    confirmAction('已经掌握了吗？确认后将从错题本移除。', function () {
                        api('/api/v1/student/wrong-book/' + id, { method: 'DELETE' }).then(function () {
                            toast('已移除');
                            pageWrongBook();
                        }).catch(function (e) {
                            toast(e.message, true);
                        });
                    });
                };
            });
        }).catch(function (e) {
            qs('#wb-list', page).innerHTML = esc(e.message);
        });
    }

    /* ---------------- 学员：错题重练 ---------------- */

    function startWrongPractice() {
        api('/api/v1/student/wrong-book/practice?count=20').then(function (list) {
            if (!list || !list.length) {
                toast('错题本里还没有题目');
                return;
            }
            examSession = { wrongPractice: true, questions: list, picked: {} };
            renderWrongPractice();
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    function renderWrongPractice() {
        var items = examSession.questions || [];
        var html = items.map(function (q, i) {
            var multi = q.quType === 2;
            var opts = (q.options || []).map(function (o, oi) {
                return '<label class="opt"><input type="' + (multi ? 'checkbox' : 'radio')
                    + '" name="wq' + q.questionId + '" value="' + o.id + '">'
                    + '<span><span class="letter">' + LETTERS.charAt(oi) + '.</span> '
                    + esc(o.optionText) + '</span></label>';
            }).join('');
            return '<div class="q-item" data-qid="' + q.questionId + '"><div class="q-title">'
                + '<span class="idx">' + (i + 1) + '.</span>' + esc(q.content)
                + ' <span class="tag gray">' + (TYPE_TEXT[q.quType] || '') + '</span></div>'
                + '<div class="opts">' + opts + '</div></div>';
        }).join('');

        app().innerHTML = '<div class="content" style="max-width:920px;margin:0 auto">'
            + '<div class="exam-head"><div><strong>错题重练</strong>'
            + '<div style="font-size:12px;color:#6b7c74;margin-top:4px">共 ' + items.length
            + ' 道错题，答对后将自动移出错题本</div></div>'
            + '<div style="display:flex;align-items:center;gap:12px">'
            + '<button class="btn gray" id="wp-back" type="button">返回错题本</button>'
            + '<button class="btn" id="wp-submit" type="button">提交重练</button></div></div>'
            + '<div style="color:#6b7c74;font-size:13px;margin:0 0 14px">提示：提交后立即展示标准答案与专业解析，可反复练习。</div>'
            + html + '<div style="margin:20px 0 40px;text-align:center">'
            + '<button class="btn" id="wp-submit2" type="button" style="padding:12px 40px">提交重练</button></div></div>';

        qsa('.q-item').forEach(function (item) {
            qsa('input', item).forEach(function (input) {
                input.onchange = function () {
                    var row = input.closest('.opt');
                    if (input.type === 'radio') {
                        qsa('.opt', item).forEach(function (n) {
                            n.classList.remove('checked');
                        });
                        row.classList.add('checked');
                    } else {
                        row.classList.toggle('checked', input.checked);
                    }
                };
            });
        });
        qs('#wp-submit').onclick = submitWrongPractice;
        qs('#wp-submit2').onclick = submitWrongPractice;
        qs('#wp-back').onclick = function () {
            examSession = null;
            go('#/student/wrong');
        };
    }

    function submitWrongPractice() {
        if (!examSession || !examSession.wrongPractice) return;
        var total = qsa('.q-item').length;
        var answered = qsa('.q-item').filter(function (item) {
            return qsa('input:checked', item).length > 0;
        }).length;
        if (answered < total) {
            toast('还有题目未作答，请全部作答后提交', true);
            return;
        }
        api('/api/v1/student/wrong-book/practice/check', {
            method: 'POST',
            body: { answers: collectAnswers() }
        }).then(function (res) {
            examSession = null;
            renderWrongResult(res);
        }).catch(function (e) {
            toast(e.message, true);
        });
    }

    function renderWrongResult(res) {
        var items = (res.items || []).map(function (a, i) {
            var opts = (a.options || []).map(function (o, oi) {
                return '<div>' + LETTERS.charAt(oi) + '. ' + esc(o.optionText)
                    + (o.isRight === 1 ? ' <span class="ok-text">√</span>' : '') + '</div>';
            }).join('');
            return '<div class="q-item"><div class="q-title"><span class="idx">' + (i + 1) + '.</span>'
                + esc(a.content) + ' <span class="tag gray">' + (TYPE_TEXT[a.quType] || '') + '</span>'
                + (a.isCorrect === 1 ? ' <span class="tag">已掌握</span>' : ' <span class="tag red">仍需复习</span>') + '</div>'
                + '<div style="line-height:1.9;font-size:13px">' + opts + '</div>'
                + '<div class="answer-line">我的答案：' + (a.isCorrect === 1
                    ? '<span class="ok-text">' + esc(a.myAnswer || '未作答') + '</span>'
                    : '<span class="bad-text">' + esc(a.myAnswer || '未作答') + '</span>')
                + '　标准答案：<span class="ok-text">' + esc(a.rightAnswer) + '</span></div>'
                + (a.analysis ? '<div class="analysis">专业解析：' + esc(a.analysis) + '</div>' : '') + '</div>';
        }).join('');
        app().innerHTML = '<div class="content" style="max-width:920px;margin:0 auto">'
            + '<div class="card"><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">'
            + '<h3 style="margin:0">错题重练结果</h3><span class="tag">本次答对 '
            + (res.correct || 0) + ' / ' + (res.total || 0) + ' 题</span>'
            + '<span class="tag gray">错题本剩余 ' + (res.remainWrong || 0) + ' 题</span></div>'
            + '<p style="color:#6b7c74;margin:10px 0 16px">答对的题目已自动移出错题本，答错的已累计错题次数。可继续反复练习直至全部掌握。</p>'
            + items
            + '<div style="display:flex;gap:12px;flex-wrap:wrap;margin:18px 0 6px">'
            + '<button class="btn" id="wr-again" type="button">再练一轮</button>'
            + '<button class="btn gray" id="wr-back" type="button">返回错题本</button></div></div></div>';
        qs('#wr-again').onclick = startWrongPractice;
        qs('#wr-back').onclick = function () {
            go('#/student/wrong');
        };
    }

    /* 供后半部分使用 */
    window.KS1 = {
        esc: esc,
        h: h,
        qs: qs,
        qsa: qsa,
        fmtTime: fmtTime,
        toApiTime: toApiTime,
        toast: toast,
        api: api,
        openModal: openModal,
        confirmAction: confirmAction,
        layout: layout,
        go: go,
        saveLogin: saveLogin,
        clearLogin: clearLogin,
        logout: logout,
        state: state,
        isAdmin: isAdmin,
        LETTERS: LETTERS,
        TYPE_TEXT: TYPE_TEXT,
        statBox: statBox,
        pagerHtml: pagerHtml,
        bindPager: bindPager,
        setExamSession: function (v) {
            examSession = v;
        },
        getExamSession: function () {
            return examSession;
        }
    };

    window.addEventListener('hashchange', render);
    window.addEventListener('DOMContentLoaded', function () {
        if (window.KS1InitExtra) {
            window.KS1InitExtra();
        }
        render();
    });
})();
