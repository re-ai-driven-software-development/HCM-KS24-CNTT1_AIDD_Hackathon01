package com.booknest.dto;

public class MemberReportRow {
  private final Long memberId;
  private final String memberName;
  private final int returnedCount;
  private final int lateCount;
  private final long totalFine;

  public MemberReportRow(
      Long memberId, String memberName, int returnedCount, int lateCount, long totalFine) {
    this.memberId = memberId;
    this.memberName = memberName;
    this.returnedCount = returnedCount;
    this.lateCount = lateCount;
    this.totalFine = totalFine;
  }

  public Long getMemberId() { return memberId; }
  public String getMemberName() { return memberName; }
  public int getReturnedCount() { return returnedCount; }
  public int getLateCount() { return lateCount; }
  public long getTotalFine() { return totalFine; }
}
