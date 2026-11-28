package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.StatDtos;
import com.ks1.exam.service.ExamService;
import com.ks1.exam.service.StatService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 学员端：参加考试、成绩、错题本
 */
@Tag(name = "学员-考试")
@RestController
@RequestMapping("/api/v1/student")
@RequiredArgsConstructor
public class StudentController {

    private final ExamService examService;
    private final StatService statService;

    @GetMapping("/exams")
    public ApiResult<List<ExamDtos.ExamRow>> exams() {
        return ApiResult.ok(examService.listForStudent(UserContext.userId()));
    }

    @PostMapping("/exams/{examId}/start")
    public ApiResult<ExamDtos.StartResult> start(@PathVariable Long examId) {
        return ApiResult.ok(examService.start(examId, UserContext.userId()));
    }

    @PostMapping("/records/{recordId}/submit")
    public ApiResult<?> submit(@PathVariable Long recordId,
                               @RequestBody ExamDtos.SubmitRequest request) {
        Long userId = UserContext.userId();
        ExamDtos.RecordRow row = examService.submit(recordId, userId, request);
        // 每日练习交卷后立即返回标准答案与专业解析
        if (examService.isDailyRecord(recordId)) {
            return ApiResult.ok(examService.recordDetail(recordId, userId, false));
        }
        return ApiResult.ok(row);
    }

    @GetMapping("/records")
    public ApiResult<List<ExamDtos.RecordRow>> records() {
        return ApiResult.ok(examService.myRecords(UserContext.userId()));
    }

    @GetMapping("/records/{recordId}")
    public ApiResult<ExamDtos.RecordDetail> recordDetail(@PathVariable Long recordId) {
        return ApiResult.ok(examService.recordDetail(recordId, UserContext.userId(), false));
    }

    @GetMapping("/wrong-book")
    public ApiResult<List<StatDtos.WrongBookRow>> wrongBook() {
        return ApiResult.ok(statService.wrongBook(UserContext.userId()));
    }

    @DeleteMapping("/wrong-book/{id}")
    public ApiResult<Void> removeWrong(@PathVariable Long id) {
        statService.removeWrong(UserContext.userId(), id);
        return ApiResult.ok();
    }

    @GetMapping("/stat")
    public ApiResult<StatDtos.StudentStat> stat() {
        return ApiResult.ok(statService.studentStat(UserContext.userId()));
    }

    /** 个人学习看板：近 7 日答题趋势与薄弱题库 */
    @GetMapping("/stat/trend")
    public ApiResult<StatDtos.StudentTrend> trend() {
        return ApiResult.ok(statService.studentTrend(UserContext.userId()));
    }
}
