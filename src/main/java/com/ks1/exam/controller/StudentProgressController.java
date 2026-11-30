package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.dto.PracticeProgressDtos;
import com.ks1.exam.service.PracticeProgressService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 学员端：刷题进度同步（换设备续刷）
 */
@Tag(name = "学员-刷题进度")
@RestController
@RequestMapping("/api/v1/student/practice/progress")
@RequiredArgsConstructor
public class StudentProgressController {

    private final PracticeProgressService progressService;

    /** 拉取指定练习的进度，没有记录时 data 为 null */
    @GetMapping
    public ApiResult<PracticeProgressDtos.ProgressView> get(@RequestParam String drillKey) {
        return ApiResult.ok(progressService.get(UserContext.userId(), drillKey));
    }

    /** 当前用户全部练习进度 */
    @GetMapping("/list")
    public ApiResult<List<PracticeProgressDtos.ProgressView>> list() {
        return ApiResult.ok(progressService.list(UserContext.userId()));
    }

    /** 上报进度（题目顺序、作答记录、当前题号） */
    @PutMapping
    public ApiResult<PracticeProgressDtos.ProgressView> save(
            @Valid @RequestBody PracticeProgressDtos.SaveRequest request) {
        return ApiResult.ok(progressService.save(UserContext.userId(), request));
    }

    /** 清除指定练习的进度 */
    @DeleteMapping
    public ApiResult<Void> remove(@RequestParam String drillKey) {
        progressService.remove(UserContext.userId(), drillKey);
        return ApiResult.ok();
    }
}
