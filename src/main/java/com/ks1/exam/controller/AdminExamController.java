package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.StatDtos;
import com.ks1.exam.service.ExamService;
import com.ks1.exam.service.StatService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 管理端（只读）：查看考试与员工答题情况。
 * 管理员与超级管理员均可访问；考试与成绩的维护操作仅超级管理员可用。
 */
@Tag(name = "管理-答题情况")
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminExamController {

    private final ExamService examService;
    private final StatService statService;

    @GetMapping("/exams")
    public ApiResult<List<ExamDtos.ExamRow>> exams(@RequestParam(required = false) String keyword) {
        return ApiResult.ok(examService.listForAdmin(keyword));
    }

    @GetMapping("/exams/{id}/records")
    public ApiResult<List<ExamDtos.RecordRow>> records(@PathVariable Long id) {
        return ApiResult.ok(examService.recordsOfExam(id));
    }

    @GetMapping("/records/{recordId}")
    public ApiResult<ExamDtos.RecordDetail> recordDetail(@PathVariable Long recordId) {
        return ApiResult.ok(examService.recordDetail(recordId, 0L, true));
    }

    @GetMapping("/stat")
    public ApiResult<StatDtos.AdminStat> stat() {
        return ApiResult.ok(statService.adminStat());
    }
}
