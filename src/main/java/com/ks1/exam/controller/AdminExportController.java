package com.ks1.exam.controller;

import com.ks1.exam.service.ExportService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;

/**
 * 管理端：报表导出（Excel）
 */
@Tag(name = "管理-报表导出")
@RestController
@RequestMapping("/api/v1/admin/export")
@RequiredArgsConstructor
public class AdminExportController {

    private static final MediaType XLSX =
            MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private final ExportService exportService;

    /** 导出某日每日练习的参与明细 */
    @GetMapping("/daily-participation/{practiceId}")
    public ResponseEntity<byte[]> exportParticipation(@PathVariable Long practiceId) {
        byte[] data = exportService.exportParticipation(practiceId);
        return download(data, "每日练习参与情况-" + practiceId + ".xlsx");
    }

    /** 导出某场考试的员工成绩 */
    @GetMapping("/exam-records/{examId}")
    public ResponseEntity<byte[]> exportExamRecords(@PathVariable Long examId) {
        byte[] data = exportService.exportExamRecords(examId);
        return download(data, "考试成绩-" + examId + ".xlsx");
    }

    private ResponseEntity<byte[]> download(byte[] data, String fileName) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(XLSX);
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename(fileName, StandardCharsets.UTF_8)
                .build());
        headers.setContentLength(data.length);
        return new ResponseEntity<>(data, headers, org.springframework.http.HttpStatus.OK);
    }
}
