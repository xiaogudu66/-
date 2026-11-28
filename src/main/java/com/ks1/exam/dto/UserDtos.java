package com.ks1.exam.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 用户与部门管理相关对象
 */
public final class UserDtos {

    private UserDtos() {
    }

    @Data
    public static class SaveUserRequest {
        @NotBlank(message = "请输入登录账号")
        private String username;
        /** 新增时必填；修改时留空表示不改密码 */
        private String password;
        @NotBlank(message = "请输入姓名")
        private String realName;
        private String phone;
        private Long deptId;
        private String roleCode = "EMPLOYEE";
        private Integer enabled = 1;
    }

    public record UserRow(Long id, String username, String phone, String realName, Long deptId, String deptName,
                          String roleCode, Integer enabled, LocalDateTime createdAt) {
    }

    @Data
    public static class SaveDeptRequest {
        @NotBlank(message = "请输入部门名称")
        private String deptName;
        private Long parentId = 0L;
        private Integer sortNo = 0;
    }

    public record DeptRow(Long id, String deptName, Long parentId, Integer sortNo) {
    }

    /** 员工批量导入结果 */
    public record ImportUserResult(int total, int success, int failed, List<String> errors) {
    }
}
