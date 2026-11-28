package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.FavoriteMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.WrongBookMapper;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.QuestionDtos;
import com.ks1.exam.dto.StatDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeSet;
import java.util.stream.Collectors;

/**
 * 收藏夹：标记录入重点题目，支持考前集中复习与收藏专项练习。
 */
@Service
@RequiredArgsConstructor
public class FavoriteService {

    private static final String LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    private final FavoriteMapper favoriteMapper;
    private final QuestionMapper questionMapper;
    private final WrongBookMapper wrongBookMapper;
    private final QuestionService questionService;

    public void add(Long userId, Long questionId) {
        if (questionId == null) {
            throw new BizException("请选择题目");
        }
        if (questionMapper.selectById(questionId) == null) {
            throw new BizException("题目不存在或已删除");
        }
        Long exists = favoriteMapper.selectCount(new LambdaQueryWrapper<Entities.Favorite>()
                .eq(Entities.Favorite::getUserId, userId)
                .eq(Entities.Favorite::getQuestionId, questionId));
        if (exists != null && exists > 0) {
            return;
        }
        Entities.Favorite favorite = new Entities.Favorite();
        favorite.setUserId(userId);
        favorite.setQuestionId(questionId);
        favorite.setCreatedAt(LocalDateTime.now());
        favoriteMapper.insert(favorite);
    }

    public void remove(Long userId, Long questionId) {
        favoriteMapper.delete(new LambdaQueryWrapper<Entities.Favorite>()
                .eq(Entities.Favorite::getUserId, userId)
                .eq(Entities.Favorite::getQuestionId, questionId));
    }

    public List<StatDtos.FavoriteRow> list(Long userId) {
        List<Entities.Favorite> favorites = favoriteMapper.selectList(new LambdaQueryWrapper<Entities.Favorite>()
                .eq(Entities.Favorite::getUserId, userId)
                .orderByDesc(Entities.Favorite::getId));
        if (favorites.isEmpty()) {
            return List.of();
        }
        List<Long> questionIds = favorites.stream().map(Entities.Favorite::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);
        Map<Long, String> categoryNames = questionService.categoryNames();

        List<StatDtos.FavoriteRow> rows = new ArrayList<>();
        for (Entities.Favorite favorite : favorites) {
            Entities.Question q = questions.get(favorite.getQuestionId());
            if (q == null) {
                continue;
            }
            rows.add(new StatDtos.FavoriteRow(favorite.getId(), q.getId(), q.getContent(), q.getQuType(),
                    categoryNames.get(q.getCategoryId()), q.getAnalysis(), favorite.getCreatedAt(),
                    options.getOrDefault(q.getId(), List.of())));
        }
        return rows;
    }

    /** 收藏专项练习：随机抽取收藏题，不返回正确答案 */
    public List<StatDtos.WrongPracticeQuestion> practice(Long userId, Integer count) {
        List<Entities.Favorite> favorites = favoriteMapper.selectList(new LambdaQueryWrapper<Entities.Favorite>()
                .eq(Entities.Favorite::getUserId, userId)
                .orderByDesc(Entities.Favorite::getId));
        if (favorites.isEmpty()) {
            return List.of();
        }
        Collections.shuffle(favorites);
        int size = Math.min(count == null || count < 1 ? 20 : count, favorites.size());
        List<Long> questionIds = favorites.subList(0, size).stream()
                .map(Entities.Favorite::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);
        Map<Long, String> categoryNames = questionService.categoryNames();

        List<StatDtos.WrongPracticeQuestion> rows = new ArrayList<>();
        for (Long id : questionIds) {
            Entities.Question q = questions.get(id);
            if (q == null) {
                continue;
            }
            rows.add(new StatDtos.WrongPracticeQuestion(q.getId(), q.getQuType(), q.getContent(),
                    categoryNames.get(q.getCategoryId()), hideRight(options.getOrDefault(q.getId(), List.of()))));
        }
        return rows;
    }

    /** 收藏练习判分：答错自动归集错题本，答对不影响收藏 */
    @Transactional
    public StatDtos.WrongCheckResult check(Long userId, ExamDtos.SubmitRequest request) {
        if (request == null || request.getAnswers() == null || request.getAnswers().isEmpty()) {
            throw new BizException("请先作答后再提交");
        }
        List<Long> submittedIds = request.getAnswers().stream()
                .map(ExamDtos.AnswerItem::getQuestionId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (submittedIds.isEmpty()) {
            throw new BizException("请先作答后再提交");
        }
        Map<Long, String> submitted = new HashMap<>();
        for (ExamDtos.AnswerItem item : request.getAnswers()) {
            if (item.getQuestionId() != null) {
                submitted.put(item.getQuestionId(), item.getAnswerText());
            }
        }
        Map<Long, Entities.Question> questions = new HashMap<>();
        questionMapper.selectBatchIds(submittedIds).forEach(q -> questions.put(q.getId(), q));
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(submittedIds);

        int correct = 0;
        List<StatDtos.WrongCheckItem> items = new ArrayList<>();
        for (Long questionId : submittedIds) {
            Entities.Question q = questions.get(questionId);
            if (q == null) {
                continue;
            }
            List<QuestionDtos.OptionView> opts = options.getOrDefault(questionId, List.of());
            String rightKey = rightAnswerKey(opts);
            String mine = normalize(submitted.get(questionId));
            boolean rightFlag = !mine.isEmpty() && mine.equals(rightKey);
            if (rightFlag) {
                correct++;
            } else {
                markWrong(userId, questionId);
            }
            items.add(new StatDtos.WrongCheckItem(questionId, q.getQuType(), q.getContent(),
                    letters(mine, opts), letters(rightKey, opts), rightFlag ? 1 : 0, q.getAnalysis(), opts));
        }
        Long remain = favoriteMapper.selectCount(new LambdaQueryWrapper<Entities.Favorite>()
                .eq(Entities.Favorite::getUserId, userId));
        return new StatDtos.WrongCheckResult(items.size(), correct, items.size() - correct,
                remain == null ? 0 : remain.intValue(), items);
    }

    public Long count(Long userId) {
        Long count = favoriteMapper.selectCount(new LambdaQueryWrapper<Entities.Favorite>()
                .eq(Entities.Favorite::getUserId, userId));
        return count == null ? 0L : count;
    }

    private List<QuestionDtos.OptionView> hideRight(List<QuestionDtos.OptionView> options) {
        return options.stream()
                .map(o -> new QuestionDtos.OptionView(o.id(), o.optionText(), null, o.sortNo()))
                .toList();
    }

    private String rightAnswerKey(List<QuestionDtos.OptionView> options) {
        return options.stream()
                .filter(o -> o.isRight() != null && o.isRight() == 1)
                .map(o -> Long.valueOf(o.id()))
                .sorted()
                .map(String::valueOf)
                .collect(Collectors.joining(","));
    }

    private String normalize(String answer) {
        if (!StringUtils.hasText(answer)) {
            return "";
        }
        TreeSet<Long> ids = new TreeSet<>();
        for (String part : answer.split(",")) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            try {
                ids.add(Long.valueOf(trimmed));
            } catch (NumberFormatException ignored) {
                // 忽略非法内容
            }
        }
        return ids.stream().map(String::valueOf).collect(Collectors.joining(","));
    }

    private String letters(String answerKey, List<QuestionDtos.OptionView> options) {
        if (!StringUtils.hasText(answerKey)) {
            return "";
        }
        List<String> result = new ArrayList<>();
        for (String part : answerKey.split(",")) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            for (int i = 0; i < options.size(); i++) {
                if (String.valueOf(options.get(i).id()).equals(trimmed)) {
                    result.add(String.valueOf(LETTERS.charAt(i)));
                    break;
                }
            }
        }
        return String.join(",", result);
    }

    private void markWrong(Long userId, Long questionId) {
        Entities.WrongBook book = wrongBookMapper.selectOne(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId)
                .eq(Entities.WrongBook::getQuestionId, questionId)
                .last("limit 1"));
        if (book == null) {
            book = new Entities.WrongBook();
            book.setUserId(userId);
            book.setQuestionId(questionId);
            book.setWrongTimes(1);
            book.setLastWrongAt(LocalDateTime.now());
            wrongBookMapper.insert(book);
        } else {
            book.setWrongTimes((book.getWrongTimes() == null ? 0 : book.getWrongTimes()) + 1);
            book.setLastWrongAt(LocalDateTime.now());
            wrongBookMapper.updateById(book);
        }
    }
}
