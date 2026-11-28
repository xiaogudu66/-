package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.dto.UserDtos;
import com.ks1.exam.service.UserService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * 超级管理端：用户、角色与部门
 */
@Tag(name = "超级管理-用户部门")
@RestController
@RequestMapping("/api/v1/super")
@RequiredArgsConstructor
public class AdminUserController {

    private final UserService userService;

    @GetMapping("/users")
    public ApiResult<PageResult<UserDtos.UserRow>> users(@RequestParam(required = false) String keyword,
                                                         @RequestParam(required = false) Long deptId,
                                                         @RequestParam(defaultValue = "1") long page,
                                                         @RequestParam(defaultValue = "10") long size) {
        return ApiResult.ok(userService.page(keyword, deptId, page, size));
    }

    @PostMapping("/users")
    public ApiResult<Long> createUser(@Valid @RequestBody UserDtos.SaveUserRequest request) {
        return ApiResult.ok(userService.create(request));
    }

    @PutMapping("/users/{id}")
    public ApiResult<Void> updateUser(@PathVariable Long id, @RequestBody UserDtos.SaveUserRequest request) {
        userService.update(id, request);
        return ApiResult.ok();
    }

    @DeleteMapping("/users/{id}")
    public ApiResult<Void> deleteUser(@PathVariable Long id) {
        userService.delete(id, UserContext.userId());
        return ApiResult.ok();
    }

    /** 超级管理员指定某人为管理员 / 取消管理员 */
    @PostMapping("/users/{id}/role")
    public ApiResult<Void> changeRole(@PathVariable Long id, @RequestParam String roleCode) {
        userService.changeRole(id, roleCode);
        return ApiResult.ok();
    }

    /** 员工批量导入：Excel 列顺序为账号、姓名、手机号、部门、角色（可选） */
    @PostMapping("/users/import")
    public ApiResult<UserDtos.ImportUserResult> importUsers(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "deptId", required = false) Long deptId) {
        return ApiResult.ok(userService.importUsers(file, deptId));
    }

    @GetMapping("/depts")
    public ApiResult<List<UserDtos.DeptRow>> depts() {
        return ApiResult.ok(userService.listDepts());
    }

    @PostMapping("/depts")
    public ApiResult<Long> createDept(@Valid @RequestBody UserDtos.SaveDeptRequest request) {
        return ApiResult.ok(userService.saveDept(null, request));
    }

    @PutMapping("/depts/{id}")
    public ApiResult<Long> updateDept(@PathVariable Long id, @Valid @RequestBody UserDtos.SaveDeptRequest request) {
        return ApiResult.ok(userService.saveDept(id, request));
    }

    @DeleteMapping("/depts/{id}")
    public ApiResult<Void> deleteDept(@PathVariable Long id) {
        userService.deleteDept(id);
        return ApiResult.ok();
    }
}
