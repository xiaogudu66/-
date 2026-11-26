const api = require('../../utils/api');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function decode(value) {
  try {
    return decodeURIComponent(value || '');
  } catch (e) {
    return value || '';
  }
}

function timerText(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
}

function normalizeQuestions(list) {
  return (list || []).map((q, qi) => {
    const options = (q.options || []).map((o, oi) => ({
      id: String(o.id),
      label: LETTERS.charAt(oi),
      text: o.optionText,
      checked: false
    }));
    return {
      questionId: q.questionId,
      quType: q.quType,
      content: q.content,
      categoryName: q.categoryName || '',
      score: q.score || 0,
      typeText: quTypeText(q.quType),
      index: qi + 1,
      answerText: '',
      options: options
    };
  });
}

function quTypeText(quType) {
  if (quType === 2) return '多选题';
  if (quType === 3) return '判断题';
  return '单选题';
}

Page({
  data: {
    mode: 'exam',
    title: '',
    loading: true,
    error: '',
    recordId: null,
    totalCount: 0,
    totalScore: 0,
    durationMinutes: 0,
    remainSeconds: 0,
    timer: '',
    questions: [],
    answeredCount: 0,
    submitting: false,
    wrongResult: null,
    wrongItems: []
  },

  onLoad(options) {
    if (!api.requireLogin()) return;
    const mode = options.mode || 'exam';
    const title = decode(options.title) || (mode === 'wrong' ? '错题重练' : '答题');
    this.setData({ mode: mode, title: title });
    wx.setNavigationBarTitle({ title: title });
    if (mode === 'wrong') {
      this.loadWrongPractice();
    } else {
      this.loadExam(options.examId);
    }
  },

  onUnload() {
    this.clearTimer();
  },

  loadExam(examId) {
    this.setData({ loading: true, error: '' });
    api.request('/api/v1/student/exams/' + examId + '/start', { method: 'POST' }).then(res => {
      const questions = normalizeQuestions(res.questions);
      this.setData({
        recordId: res.recordId,
        title: res.examTitle || this.data.title,
        totalCount: res.totalCount || questions.length,
        totalScore: res.totalScore || 0,
        durationMinutes: res.durationMinutes || 0,
        remainSeconds: res.remainSeconds || 0,
        timer: timerText(res.remainSeconds || 0),
        questions: questions,
        answeredCount: 0,
        loading: false
      });
      if (res.remainSeconds > 0) {
        this.startTimer();
      }
    }).catch(err => {
      this.setData({ loading: false, error: err.message });
    });
  },

  loadWrongPractice() {
    this.setData({ loading: true, error: '' });
    api.request('/api/v1/student/wrong-book/practice?count=20').then(list => {
      const questions = normalizeQuestions(list);
      this.setData({
        questions: questions,
        totalCount: questions.length,
        loading: false
      });
      if (!questions.length) {
        this.setData({ error: '暂无可重练的错题' });
      }
    }).catch(err => {
      this.setData({ loading: false, error: err.message });
    });
  },

  startTimer() {
    this.clearTimer();
    this.timerHandle = setInterval(() => {
      const left = this.data.remainSeconds - 1;
      if (left <= 0) {
        this.setData({ remainSeconds: 0, timer: '00:00' });
        this.clearTimer();
        this.doSubmit(true);
        return;
      }
      this.setData({ remainSeconds: left, timer: timerText(left) });
    }, 1000);
  },

  clearTimer() {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  },

  onOption(e) {
    const qi = Number(e.currentTarget.dataset.qi);
    const oi = Number(e.currentTarget.dataset.oi);
    const questions = this.data.questions;
    const q = questions[qi];
    if (!q) return;
    if (q.quType === 2) {
      q.options[oi].checked = !q.options[oi].checked;
    } else {
      q.options.forEach((opt, idx) => {
        opt.checked = idx === oi;
      });
    }
    q.answerText = q.options.filter(opt => opt.checked).map(opt => opt.id).join(',');
    let answered = 0;
    questions.forEach(item => {
      if (item.answerText) answered++;
    });
    this.setData({ questions: questions, answeredCount: answered });
  },

  confirmSubmit() {
    if (this.data.submitting || this.data.wrongResult) return;
    const unanswered = this.data.questions.filter(q => !q.answerText).length;
    if (unanswered > 0) {
      wx.showModal({
        title: '确认交卷',
        content: '还有 ' + unanswered + ' 题未作答，确定交卷吗？',
        success: res => {
          if (res.confirm) this.doSubmit(false);
        }
      });
      return;
    }
    this.doSubmit(false);
  },

  doSubmit(auto) {
    if (this.data.submitting || this.data.wrongResult) return;
    const answers = this.data.questions.map(q => ({
      questionId: q.questionId,
      answerText: q.answerText || ''
    }));
    if (!answers.length) return;
    this.clearTimer();
    this.setData({ submitting: true });

    if (this.data.mode === 'wrong') {
      api.request('/api/v1/student/wrong-book/practice/check', {
        method: 'POST',
        data: { answers: answers }
      }).then(result => {
        const items = (result.items || []).map(item => ({
          questionId: item.questionId,
          content: item.content,
          quTypeText: quTypeText(item.quType),
          myAnswer: item.myAnswer || '未作答',
          rightAnswer: item.rightAnswer || '',
          isCorrect: item.isCorrect,
          analysis: item.analysis || '',
          options: (item.options || []).map((o, oi) => ({
            label: LETTERS.charAt(oi),
            text: o.optionText,
            right: o.isRight === 1
          }))
        }));
        this.setData({ wrongResult: result, wrongItems: items, submitting: false });
        wx.pageScrollTo({ scrollTop: 0, duration: 200 });
      }).catch(err => {
        api.toast(err.message);
        this.setData({ submitting: false });
      });
      return;
    }

    api.request('/api/v1/student/records/' + this.data.recordId + '/submit', {
      method: 'POST',
      data: { answers: answers }
    }).then(() => {
      if (auto) api.toast('时间到，已自动交卷');
      wx.redirectTo({ url: '/pages/result/result?recordId=' + this.data.recordId });
    }).catch(err => {
      api.toast(err.message);
      this.setData({ submitting: false });
    });
  },

  back() {
    wx.navigateBack({ delta: 1 });
  }
});
