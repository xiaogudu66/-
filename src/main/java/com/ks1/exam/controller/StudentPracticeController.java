package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.dto.DailyPracticeDtos;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.QuestionDtos;
import com.ks1.exam.dto.StatDtos;
import com.ks1.exam.service.DailyPracticeService;
import com.ks1.exam.service.QuestionService;
import com.ks1.exam.service.StatService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 学员端：每日固定练习、错题重练
 */
@Tag(name = "学员-每日练习")
@RestController
@RequestMapping("/api/v1/student")
@RequiredArgsConstructor
public class StudentPracticeController {

    private final DailyPracticeService dailyPracticeService;
    private final StatService statService;
    private final QuestionService questionService;

    /** 今日必练（节假日返回空） */
    @GetMapping("/daily-practice/today")
    public ApiResult<DailyPracticeDtos.DailyPracticeView> today() {
        return ApiResult.ok(dailyPracticeService.today(UserContext.userId()));
    }

    /** 最近练习记录与完成情况 */
    @GetMapping("/daily-practice/history")
    public ApiResult<List<DailyPracticeDtos.DailyPracticeView>> history(
            @RequestParam(defaultValue = "30") Integer days) {
        return ApiResult.ok(dailyPracticeService.history(UserContext.userId(), days == null ? 30 : days));
    }

    /** 错题重练：随机抽取个人错题，不返回答案 */
    @GetMapping("/wrong-book/practice")
    public ApiResult<List<StatDtos.WrongPracticeQuestion>> wrongPractice(
            @RequestParam(defaultValue = "20") Integer count) {
        return ApiResult.ok(statService.wrongPractice(UserContext.userId(), count));
    }

    /** 错题重练交卷：立即返回标准答案、解析，并自动归集错题 */
    @PostMapping("/wrong-book/practice/check")
    public ApiResult<StatDtos.WrongCheckResult> checkWrongPractice(
            @RequestBody ExamDtos.SubmitRequest request) {
        return ApiResult.ok(statService.checkWrongPractice(UserContext.userId(), request));
    }

    /** 题库分类与各分类题量（学员端首页、筛选用） */
    @GetMapping("/categories")
    public ApiResult<List<QuestionDtos.CategoryStat>> categories() {
        return ApiResult.ok(questionService.categoryStats());
    }

    /** 题库浏览：按分类分页查询题目（含选项） */
    @GetMapping("/questions/browse")
    public ApiResult<QuestionDtos.QuestionPageResult> browseQuestions(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer size) {
        return ApiResult.ok(questionService.browseQuestions(categoryId, page, size));
    }

    /** 题库练习：随机抽取指定分类的题目进行逐题练习 */
    @GetMapping("/questions/practice")
    public ApiResult<List<QuestionDtos.PracticeQuestion>> startPractice(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(defaultValue = "20") Integer count) {
        return ApiResult.ok(questionService.startPractice(UserContext.userId(), categoryId, count));
    }

    /** 提交单题答案：即时返回对错和解析 */
    @PostMapping("/questions/practice/check")
    public ApiResult<QuestionDtos.PracticeCheckResult> checkPracticeAnswer(
            @RequestBody QuestionDtos.PracticeCheckRequest request) {
        return ApiResult.ok(questionService.checkPracticeAnswer(UserContext.userId(), request));
    }
}
