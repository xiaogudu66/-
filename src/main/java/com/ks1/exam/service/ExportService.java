package com.ks1.exam.service;

import com.ks1.exam.common.BizException;
import com.ks1.exam.dto.DailyPracticeDtos;
import com.ks1.exam.dto.ExamDtos;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * 报表导出：每日练习参与情况、考试成绩单，导出为 Excel 可直接用于培训与绩效考核。
 */
@Service
@RequiredArgsConstructor
public class ExportService {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final DailyPracticeService dailyPracticeService;
    private final ExamService examService;
    private final OperationLogService operationLogService;

    public byte[] exportParticipation(Long practiceId) {
        DailyPracticeDtos.ParticipationView view = dailyPracticeService.participation(practiceId);
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("每日练习参与情况");
            CellStyle header = headerStyle(workbook);
            int rowIndex = 0;
            Row titleRow = sheet.createRow(rowIndex++);
            titleRow.createCell(0).setCellValue(view.practiceDate() + " " + view.title());
            titleRow.createCell(2).setCellValue("参与 " + view.totalUsers() + " 人，完成 " + view.completedUsers() + " 人");

            Row head = sheet.createRow(rowIndex++);
            String[] heads = {"序号", "账号", "姓名", "部门", "作答次数", "最高分", "是否完成", "最近交卷时间"};
            for (int i = 0; i < heads.length; i++) {
                Cell cell = head.createCell(i);
                cell.setCellValue(heads[i]);
                cell.setCellStyle(header);
            }

            List<DailyPracticeDtos.ParticipationRow> rows = view.rows() == null ? List.of() : view.rows();
            int index = 1;
            for (DailyPracticeDtos.ParticipationRow item : rows) {
                Row row = sheet.createRow(rowIndex++);
                row.createCell(0).setCellValue(index++);
                row.createCell(1).setCellValue(nullSafe(item.username()));
                row.createCell(2).setCellValue(nullSafe(item.realName()));
                row.createCell(3).setCellValue(nullSafe(item.deptName()));
                row.createCell(4).setCellValue(item.attemptCount() == null ? 0 : item.attemptCount());
                row.createCell(5).setCellValue(item.bestScore() == null ? 0 : item.bestScore());
                row.createCell(6).setCellValue(Boolean.TRUE.equals(item.completed()) ? "已完成" : "未完成");
                row.createCell(7).setCellValue(item.lastSubmittedAt() == null ? ""
                        : item.lastSubmittedAt().format(TIME));
            }
            for (int i = 0; i < heads.length; i++) {
                sheet.setColumnWidth(i, i == 7 ? 6000 : 4200);
            }
            workbook.write(out);
            operationLogService.record("导出报表", "导出每日练习参与情况：" + view.practiceDate() + " "
                    + view.title());
            return out.toByteArray();
        } catch (IOException e) {
            throw new BizException("导出失败：" + e.getMessage());
        }
    }

    public byte[] exportExamRecords(Long examId) {
        List<ExamDtos.RecordRow> rows = examService.recordsOfExam(examId);
        try (Workbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("考试成绩");
            CellStyle header = headerStyle(workbook);
            Row head = sheet.createRow(0);
            String[] heads = {"序号", "考生", "作答次数", "状态", "得分", "试卷总分", "答对题数", "总题数",
                    "合格线", "是否及格", "切屏次数", "开始时间", "交卷时间", "用时（分钟）"};
            for (int i = 0; i < heads.length; i++) {
                Cell cell = head.createCell(i);
                cell.setCellValue(heads[i]);
                cell.setCellStyle(header);
            }
            int rowIndex = 1;
            int index = 1;
            for (ExamDtos.RecordRow item : rows) {
                Row row = sheet.createRow(rowIndex++);
                boolean submitted = item.status() != null && item.status() == 1;
                int passScore = item.passScore() == null ? 60 : item.passScore();
                int score = item.score() == null ? 0 : item.score();
                row.createCell(0).setCellValue(index++);
                row.createCell(1).setCellValue(nullSafe(item.userName()));
                row.createCell(2).setCellValue(item.attemptNo() == null ? 0 : item.attemptNo());
                row.createCell(3).setCellValue(submitted ? "已交卷" : "进行中");
                row.createCell(4).setCellValue(score);
                row.createCell(5).setCellValue(item.totalScore() == null ? 0 : item.totalScore());
                row.createCell(6).setCellValue(item.correctCount() == null ? 0 : item.correctCount());
                row.createCell(7).setCellValue(item.totalCount() == null ? 0 : item.totalCount());
                row.createCell(8).setCellValue(passScore);
                row.createCell(9).setCellValue(submitted ? (score >= passScore ? "及格" : "不及格") : "--");
                row.createCell(10).setCellValue(item.switchCount() == null ? 0 : item.switchCount());
                row.createCell(11).setCellValue(item.startedAt() == null ? "" : item.startedAt().format(TIME));
                row.createCell(12).setCellValue(item.submittedAt() == null ? "" : item.submittedAt().format(TIME));
                row.createCell(13).setCellValue(item.costSeconds() == null ? 0
                        : Math.round(item.costSeconds() / 60.0));
            }
            for (int i = 0; i < heads.length; i++) {
                sheet.setColumnWidth(i, i == 11 || i == 12 ? 6000 : 4200);
            }
            workbook.write(out);
            operationLogService.record("导出报表", "导出考试成绩：考试ID=" + examId + "，记录数=" + rows.size());
            return out.toByteArray();
        } catch (IOException e) {
            throw new BizException("导出失败：" + e.getMessage());
        }
    }

    private CellStyle headerStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        Font font = workbook.createFont();
        font.setBold(true);
        style.setFont(font);
        return style;
    }

    private String nullSafe(String value) {
        return value == null ? "" : value;
    }
}
