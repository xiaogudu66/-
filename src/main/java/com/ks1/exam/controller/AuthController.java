package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.dto.AuthDtos;
import com.ks1.exam.service.AuthService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 登录与个人账号
 */
@Tag(name = "登录认证")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ApiResult<AuthDtos.LoginResult> login(@Valid @RequestBody AuthDtos.LoginRequest request) {
        return ApiResult.ok(authService.login(request));
    }

    /** 微信小程序免注册登录：code + 手机号授权 */
    @PostMapping("/wx-login")
    public ApiResult<AuthDtos.LoginResult> wxLogin(@RequestBody AuthDtos.WxLoginRequest request) {
        return ApiResult.ok(authService.wxLogin(request));
    }

    /** 小程序登录页判断是否展示开发模式手机号登录 */
    @GetMapping("/wx-status")
    public ApiResult<Map<String, Object>> wxStatus() {
        return ApiResult.ok(authService.wxStatus());
    }

    /** 小程序修改个人资料 */
    @PutMapping("/profile")
    public ApiResult<AuthDtos.UserInfo> updateProfile(@Valid @RequestBody AuthDtos.ProfileRequest request) {
        return ApiResult.ok(authService.updateProfile(UserContext.userId(), request));
    }

    @GetMapping("/me")
    public ApiResult<AuthDtos.UserInfo> me() {
        return ApiResult.ok(authService.currentUser(UserContext.userId()));
    }

    @PostMapping("/password")
    public ApiResult<Void> changePassword(@Valid @RequestBody AuthDtos.ChangePasswordRequest request) {
        authService.changePassword(UserContext.userId(), request);
        return ApiResult.ok();
    }
}
