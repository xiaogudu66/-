package com.ks1.exam.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

/**
 * 登录相关请求与响应对象
 */
public final class AuthDtos {

    private AuthDtos() {
    }

    @Data
    public static class LoginRequest {
        @NotBlank(message = "请输入账号")
        private String username;
        @NotBlank(message = "请输入密码")
        private String password;
    }

    /** 微信小程序登录：免注册，手机号授权后自动建号 */
    @Data
    public static class WxLoginRequest {
        /** wx.login 获取的临时 code */
        private String code;
        /** getPhoneNumber 返回的手机号 code */
        private String phoneCode;
        /** 仅开发 mock 模式：直接传入手机号 */
        private String mockPhone;
    }

    /** 个人资料修改 */
    @Data
    public static class ProfileRequest {
        @NotBlank(message = "请填写姓名")
        private String realName;
        private Long deptId;
    }

    @Data
    public static class ChangePasswordRequest {
        @NotBlank(message = "请输入原密码")
        private String oldPassword;
        @NotBlank(message = "请输入新密码")
        private String newPassword;
    }

    public record UserInfo(Long id, String username, String phone, String realName, String roleCode,
                           Long deptId, String deptName) {
    }

    public record LoginResult(String token, UserInfo user) {
    }
}
