package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.PracticeProgressMapper;
import com.ks1.exam.dto.PracticeProgressDtos;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 刷题进度：按「用户 + 练习标识」保存题目顺序、作答记录与当前题号。
 * 换设备登录后拉取同一份进度即可继续刷题。
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class PracticeProgressService {

    private static final int MAX_DRILL_KEY_LENGTH = 128;

    private final PracticeProgressMapper progressMapper;
    private final ObjectMapper objectMapper;

    public PracticeProgressDtos.ProgressView get(Long userId, String drillKey) {
        Entities.PracticeProgress progress = find(userId, drillKey);
        return progress == null ? null : toView(progress);
    }

    /** 当前用户的全部练习进度（题库列表展示「已刷 x/y」用） */
    public List<PracticeProgressDtos.ProgressView> list(Long userId) {
        List<Entities.PracticeProgress> rows = progressMapper.selectList(
                new LambdaQueryWrapper<Entities.PracticeProgress>()
                        .eq(Entities.PracticeProgress::getUserId, userId)
                        .orderByDesc(Entities.PracticeProgress::getUpdatedAt));
        List<PracticeProgressDtos.ProgressView> views = new ArrayList<>();
        for (Entities.PracticeProgress row : rows) {
            views.add(toView(row));
        }
        return views;
    }

    @Transactional
    public PracticeProgressDtos.ProgressView save(Long userId, PracticeProgressDtos.SaveRequest request) {
        if (request == null || !StringUtils.hasText(request.getDrillKey())) {
            throw new BizException("缺少练习标识");
        }
        String drillKey = request.getDrillKey().trim();
        if (drillKey.length() > MAX_DRILL_KEY_LENGTH) {
            throw new BizException("练习标识过长");
        }
        Entities.PracticeProgress exists = find(userId, drillKey);
        Entities.PracticeProgress progress = exists == null ? new Entities.PracticeProgress() : exists;
        progress.setUserId(userId);
        progress.setDrillKey(drillKey);
        progress.setCategoryId(request.getCategoryId());
        if (request.getQuestionIds() != null) {
            progress.setQuestionIds(joinIds(request.getQuestionIds()));
        }
        if (request.getAnswers() != null) {
            progress.setAnswers(writeAnswers(request.getAnswers()));
        }
        if (request.getIndex() != null) {
            progress.setCursorIndex(Math.max(0, request.getIndex()));
        }
        if (request.getLastQuestionId() != null) {
            progress.setLastQuestionId(request.getLastQuestionId());
        }
        if (request.getRound() != null) {
            progress.setRound(Math.max(1, request.getRound()));
        }
        progress.setUpdatedAt(LocalDateTime.now());

        if (exists == null) {
            if (progress.getCursorIndex() == null) {
                progress.setCursorIndex(0);
            }
            if (progress.getRound() == null) {
                progress.setRound(1);
            }
            try {
                progressMapper.insert(progress);
            } catch (DuplicateKeyException duplicate) {
                // 多端同时上报，改为更新已存在的记录
                Entities.PracticeProgress current = find(userId, drillKey);
                if (current == null) {
                    throw duplicate;
                }
                progress.setId(current.getId());
                progressMapper.updateById(progress);
            }
        } else {
            progressMapper.updateById(progress);
        }
        return toView(progress);
    }

    @Transactional
    public void remove(Long userId, String drillKey) {
        if (!StringUtils.hasText(drillKey)) {
            return;
        }
        progressMapper.delete(new LambdaQueryWrapper<Entities.PracticeProgress>()
                .eq(Entities.PracticeProgress::getUserId, userId)
                .eq(Entities.PracticeProgress::getDrillKey, drillKey.trim()));
    }

    private Entities.PracticeProgress find(Long userId, String drillKey) {
        if (userId == null || !StringUtils.hasText(drillKey)) {
            return null;
        }
        return progressMapper.selectOne(new LambdaQueryWrapper<Entities.PracticeProgress>()
                .eq(Entities.PracticeProgress::getUserId, userId)
                .eq(Entities.PracticeProgress::getDrillKey, drillKey.trim())
                .last("limit 1"));
    }

    private PracticeProgressDtos.ProgressView toView(Entities.PracticeProgress progress) {
        return new PracticeProgressDtos.ProgressView(
                progress.getDrillKey(),
                progress.getCategoryId(),
                splitIds(progress.getQuestionIds()),
                progress.getCursorIndex() == null ? 0 : progress.getCursorIndex(),
                progress.getLastQuestionId(),
                progress.getRound() == null ? 1 : progress.getRound(),
                readAnswers(progress.getAnswers()),
                progress.getUpdatedAt());
    }

    private String joinIds(List<Long> ids) {
        StringBuilder builder = new StringBuilder();
        for (Long id : ids) {
            if (id == null) {
                continue;
            }
            if (builder.length() > 0) {
                builder.append(',');
            }
            builder.append(id);
        }
        return builder.toString();
    }

    private List<Long> splitIds(String value) {
        List<Long> ids = new ArrayList<>();
        if (!StringUtils.hasText(value)) {
            return ids;
        }
        for (String part : value.split(",")) {
            String text = part.trim();
            if (text.isEmpty()) {
                continue;
            }
            try {
                ids.add(Long.parseLong(text));
            } catch (NumberFormatException ignored) {
                // 忽略非法题目ID
            }
        }
        return ids;
    }

    private String writeAnswers(Map<String, PracticeProgressDtos.AnswerState> answers) {
        try {
            return objectMapper.writeValueAsString(answers);
        } catch (Exception e) {
            log.warn("刷题进度作答记录序列化失败：{}", e.getMessage());
            return "{}";
        }
    }

    private Map<String, PracticeProgressDtos.AnswerState> readAnswers(String value) {
        if (!StringUtils.hasText(value)) {
            return new LinkedHashMap<>();
        }
        try {
            Map<String, PracticeProgressDtos.AnswerState> answers = objectMapper.readValue(
                    value, new TypeReference<Map<String, PracticeProgressDtos.AnswerState>>() {
                    });
            return answers == null ? new LinkedHashMap<>() : new LinkedHashMap<>(answers);
        } catch (Exception e) {
            log.warn("刷题进度作答记录解析失败：{}", e.getMessage());
            return new LinkedHashMap<>();
        }
    }
}
