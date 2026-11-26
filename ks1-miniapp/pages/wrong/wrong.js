const api = require('../../utils/api');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function quTypeText(quType) {
  if (quType === 2) return '多选题';
  if (quType === 3) return '判断题';
  return '单选题';
}

Page({
  data: {
    list: [],
    loading: true
  },

  onShow() {
    if (!api.requireLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load();
    wx.stopPullDownRefresh();
  },

  load() {
    this.setData({ loading: true });
    api.request('/api/v1/student/wrong-book').then(list => {
      const rows = (list || []).map(item => {
        const options = (item.options || []).map((o, oi) => ({
          label: LETTERS.charAt(oi),
          text: o.optionText,
          right: o.isRight === 1
        }));
        return Object.assign({}, item, {
          typeText: quTypeText(item.quType),
          rightAnswer: options.filter(o => o.right).map(o => o.label).join(','),
          options: options,
          lastWrongText: api.fmtTime(item.lastWrongAt)
        });
      });
      this.setData({ list: rows });
    }).catch(err => {
      api.toast(err.message);
    }).then(() => {
      this.setData({ loading: false });
    });
  },

  startPractice() {
    if (!this.data.list.length) {
      api.toast('暂无错题');
      return;
    }
    wx.navigateTo({ url: '/pages/quiz/quiz?mode=wrong&title=' + encodeURIComponent('错题重练') });
  },

  removeItem(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '移除错题',
      content: '确定从错题本移除这道题吗？',
      success: res => {
        if (!res.confirm) return;
        api.request('/api/v1/student/wrong-book/' + id, { method: 'DELETE' }).then(() => {
          api.toast('已移除', 'success');
          this.load();
        }).catch(err => {
          api.toast(err.message);
        });
      }
    });
  }
});
