package com.booknest.service;

import com.booknest.dto.CreateLoanRequest;
import com.booknest.dto.MemberReportRow;
import com.booknest.exception.ApiException;
import com.booknest.model.Book;
import com.booknest.model.Loan;
import com.booknest.model.LoanStatus;
import com.booknest.model.Member;
import com.booknest.model.RenewalHistory;
import com.booknest.repository.BookRepository;
import com.booknest.repository.LoanRepository;
import com.booknest.repository.MemberRepository;
import com.booknest.repository.RenewalHistoryRepository;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LoanService {
  public static final int LOAN_DAYS = 14;
  public static final int MAX_ACTIVE_LOANS = 3;
  public static final int PICKUP_WINDOW_DAYS = 3;
  public static final int MAX_RENEWALS_PER_LOAN = 2;
  public static final int MAX_OVERDUE_DAYS_FOR_RENEWAL = 5;
  public static final int MAX_RENEWED_DAYS_PER_MEMBER = 10;
  public static final int MIN_EXTRA_DAYS = 1;
  public static final int MAX_EXTRA_DAYS = 7;
  public static final String CONDITION_GOOD = "GOOD";
  public static final String CONDITION_MINOR_DAMAGE = "MINOR_DAMAGE";
  public static final int ON_TIME_POINTS_BONUS = 10;
  public static final int LATE_POINTS_PENALTY = 10;
  public static final int POINTS_PENALTY_OVERDUE_THRESHOLD = 4;
  public static final int MINOR_DAMAGE_FEE_PERCENT = 20;
  private static final DateTimeFormatter STRICT_DATE_FORMATTER =
      DateTimeFormatter.ofPattern("uuuu-MM-dd").withResolverStyle(ResolverStyle.STRICT);
  private static final List<LoanStatus> ACTIVE_STATUSES = List.of(LoanStatus.RESERVED, LoanStatus.BORROWED);

  private final LoanRepository loanRepository;
  private final BookRepository bookRepository;
  private final MemberRepository memberRepository;
  private final RenewalHistoryRepository renewalHistoryRepository;
  private final String configuredToday;

  public LoanService(
      LoanRepository loanRepository,
      BookRepository bookRepository,
      MemberRepository memberRepository,
      RenewalHistoryRepository renewalHistoryRepository,
      @Value("${booknest.today:2026-12-22}") String configuredToday) {
    this.loanRepository = loanRepository;
    this.bookRepository = bookRepository;
    this.memberRepository = memberRepository;
    this.renewalHistoryRepository = renewalHistoryRepository;
    this.configuredToday = configuredToday;
  }

  public LocalDate getToday() {
    return LocalDate.parse(configuredToday);
  }

  public LocalDate parseStrictDate(String rawDate, String fieldName) {
    if (rawDate == null || !rawDate.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be a valid YYYY-MM-DD date");
    }
    try {
      return LocalDate.parse(rawDate, STRICT_DATE_FORMATTER);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " is not a valid calendar date");
    }
  }

  public List<Book> listBooks() {
    return bookRepository.findAllByOrderByIdAsc();
  }

  public List<Member> listMembers() {
    return memberRepository.findAllByOrderByIdAsc();
  }

  public List<Loan> listLoans(String statusFilter, String keywordFilter, String memberIdFilter) {
    LoanStatus status = null;
    if (statusFilter != null && !statusFilter.isEmpty()) {
      try {
        status = LoanStatus.valueOf(statusFilter);
      } catch (IllegalArgumentException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid status filter");
      }
    }

    Long memberId = null;
    if (memberIdFilter != null && !memberIdFilter.isEmpty()) {
      if (!memberIdFilter.matches("^\\d+$")) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "memberId must be a positive integer");
      }
      try {
        memberId = Long.parseLong(memberIdFilter);
      } catch (NumberFormatException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "memberId must be a positive integer");
      }
      if (memberId <= 0) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "memberId must be a positive integer");
      }
      if (!memberRepository.existsById(memberId)) {
        throw new ApiException(HttpStatus.NOT_FOUND, "Member not found");
      }
    }

    List<Loan> loans = loanRepository.findAllByOrderByIdAsc();
    if (status != null) {
      final LoanStatus targetStatus = status;
      loans = loans.stream().filter(l -> l.getStatus() == targetStatus).toList();
    }
    if (memberId != null) {
      final Long targetMemberId = memberId;
      loans = loans.stream().filter(l -> l.getMember().getId().equals(targetMemberId)).toList();
    }
    String normalizedKeyword = keywordFilter == null ? "" : keywordFilter.trim().toLowerCase(Locale.ROOT);
    if (!normalizedKeyword.isEmpty()) {
      loans = loans.stream()
          .filter(l -> l.getBook().getTitle().toLowerCase(Locale.ROOT).contains(normalizedKeyword))
          .toList();
    }
    return loans;
  }

  public Loan pickupLoan(Long loanId) {
    Loan loan = loanRepository.findById(loanId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Loan not found"));
    if (loan.getStatus() != LoanStatus.RESERVED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only RESERVED loans can be picked up");
    }

    LocalDate today = getToday();
    LocalDate borrowDate = loan.getBorrowDate();
    LocalDate pickupDeadline = borrowDate.plusDays(PICKUP_WINDOW_DAYS - 1);
    if (today.isBefore(borrowDate) || today.isAfter(pickupDeadline)) {
      throw new ApiException(HttpStatus.CONFLICT, "Pickup is only allowed within 3 days from borrowDate");
    }

    loan.setStatus(LoanStatus.BORROWED);
    return loanRepository.save(loan);
  }

  public int calculateLateFine(Loan loan, LocalDate today) {
    long overdueDays = Math.max(0L, ChronoUnit.DAYS.between(loan.getDueDate(), today));
    if (overdueDays == 0) {
      return 0;
    }
    long dailyFine = loan.getBook().getDailyFine();
    long rawFine;
    if (overdueDays <= 3) {
      rawFine = overdueDays * dailyFine;
    } else {
      rawFine = 3L * dailyFine + (overdueDays - 3L) * (2L * dailyFine);
    }
    return (int) Math.min(rawFine, loan.getBook().getPrice());
  }

  private int parseExtraDays(JsonNode body) {
    if (body == null || !body.isObject() || !body.has("extraDays")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "extraDays must be an integer between 1 and 7");
    }
    JsonNode node = body.get("extraDays");
    if (node == null || node.isNull() || !node.isIntegralNumber() || !node.canConvertToInt()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "extraDays must be an integer between 1 and 7");
    }
    int extraDays = node.intValue();
    if (extraDays < MIN_EXTRA_DAYS || extraDays > MAX_EXTRA_DAYS) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "extraDays must be an integer between 1 and 7");
    }
    return extraDays;
  }

  @Transactional
  public Map<String, Object> renewLoan(Long loanId, JsonNode body) {
    int extraDays = parseExtraDays(body);
    Loan loan = loanRepository.findById(loanId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Loan not found"));
    if (loan.getStatus() != LoanStatus.BORROWED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BORROWED loans can be renewed");
    }

    LocalDate today = getToday();
    long overdueDays = Math.max(0L, ChronoUnit.DAYS.between(loan.getDueDate(), today));
    if (overdueDays > MAX_OVERDUE_DAYS_FOR_RENEWAL) {
      throw new ApiException(HttpStatus.CONFLICT, "Loans overdue by more than 5 days cannot be renewed");
    }
    if (loan.getRenewalCount() >= MAX_RENEWALS_PER_LOAN) {
      throw new ApiException(HttpStatus.CONFLICT, "A loan can be renewed at most 2 times");
    }

    int borrowedRenewedDays = loanRepository
        .findByMemberIdAndStatus(loan.getMember().getId(), LoanStatus.BORROWED)
        .stream()
        .mapToInt(Loan::getRenewedDays)
        .sum();
    if (borrowedRenewedDays + extraDays > MAX_RENEWED_DAYS_PER_MEMBER) {
      throw new ApiException(
          HttpStatus.CONFLICT,
          "Total renewed days across BORROWED loans cannot exceed 10 days");
    }

    LocalDate oldDueDate = loan.getDueDate();
    LocalDate newDueDate = (overdueDays == 0 ? oldDueDate : today).plusDays(extraDays);
    int fine = overdueDays == 0 ? 0 : calculateLateFine(loan, today);

    loan.setDueDate(newDueDate);
    loan.setRenewalCount(loan.getRenewalCount() + 1);
    loan.setRenewedDays(loan.getRenewedDays() + extraDays);
    loan.setRenewalFine(loan.getRenewalFine() + fine);
    Loan updatedLoan = loanRepository.save(loan);

    RenewalHistory record = new RenewalHistory();
    record.setLoan(updatedLoan);
    record.setOldDueDate(oldDueDate);
    record.setNewDueDate(newDueDate);
    record.setExtraDays(extraDays);
    record.setFine(fine);
    record.setRenewedDate(today);
    renewalHistoryRepository.save(record);

    List<RenewalHistory> history = renewalHistoryRepository.findByLoanIdOrderByIdAsc(loanId);
    return Map.of("loan", updatedLoan, "fine", fine, "history", history);
  }

  public Map<String, Object> getLoanRenewals(Long loanId) {
    if (!loanRepository.existsById(loanId)) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Loan not found");
    }
    List<RenewalHistory> history = renewalHistoryRepository.findByLoanIdOrderByIdAsc(loanId);
    return Map.of("loanId", loanId, "history", history);
  }

  private String parseReturnCondition(JsonNode body) {
    if (body == null) {
      return CONDITION_GOOD;
    }
    if (!body.isObject()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid JSON payload");
    }
    if (!body.has("condition") || body.get("condition").isNull()) {
      return CONDITION_GOOD;
    }
    JsonNode node = body.get("condition");
    if (!node.isTextual()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "condition must be GOOD or MINOR_DAMAGE");
    }
    String condition = node.asText();
    if (!CONDITION_GOOD.equals(condition) && !CONDITION_MINOR_DAMAGE.equals(condition)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "condition must be GOOD or MINOR_DAMAGE");
    }
    return condition;
  }

  @Transactional
  public Loan returnLoan(Long loanId, JsonNode body) {
    String condition = parseReturnCondition(body);
    Loan loan = loanRepository.findById(loanId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Loan not found"));
    if (loan.getStatus() != LoanStatus.BORROWED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BORROWED loans can be returned");
    }

    LocalDate today = getToday();
    long overdueDays = Math.max(0L, ChronoUnit.DAYS.between(loan.getDueDate(), today));
    int lateFine = calculateLateFine(loan, today);

    int damageFee = 0;
    int pointsDelta;
    if (CONDITION_MINOR_DAMAGE.equals(condition)) {
      damageFee = (int) ((((long) loan.getBook().getPrice() * MINOR_DAMAGE_FEE_PERCENT) / 100L) / 1000L * 1000L);
      pointsDelta = overdueDays >= POINTS_PENALTY_OVERDUE_THRESHOLD ? -LATE_POINTS_PENALTY : 0;
    } else {
      if (overdueDays == 0) {
        pointsDelta = ON_TIME_POINTS_BONUS;
      } else if (overdueDays >= POINTS_PENALTY_OVERDUE_THRESHOLD) {
        pointsDelta = -LATE_POINTS_PENALTY;
      } else {
        pointsDelta = 0;
      }
    }

    Member member = loan.getMember();
    int currentPoints = member.getPoints();
    int newPoints = Math.max(0, currentPoints + pointsDelta);
    int actualPointsChange = newPoints - currentPoints;
    member.setPoints(newPoints);
    memberRepository.save(member);

    loan.setLateFine(lateFine);
    loan.setDamageFee(damageFee);
    loan.setPointsChange(actualPointsChange);
    loan.setReturnCondition(condition);
    loan.setReturnedDate(today);
    loan.setStatus(LoanStatus.RETURNED);
    return loanRepository.save(loan);
  }

  public Map<String, Object> getMemberReport(String fromRaw, String toRaw) {
    LocalDate fromDate = parseStrictDate(fromRaw, "from");
    LocalDate toDate = parseStrictDate(toRaw, "to");
    if (fromDate.isAfter(toDate)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "from date must not be after to date");
    }

    List<Loan> returnedLoans =
        loanRepository.findByStatusAndReturnedDateBetween(LoanStatus.RETURNED, fromDate, toDate);
    Map<Long, ReportAccumulator> grouped = new TreeMap<>();
    for (Loan loan : returnedLoans) {
      Member member = loan.getMember();
      ReportAccumulator acc = grouped.computeIfAbsent(
          member.getId(), id -> new ReportAccumulator(id, member.getFullName()));
      acc.returnedCount += 1;
      if (loan.getReturnedDate().isAfter(loan.getDueDate())) {
        acc.lateCount += 1;
      }
      acc.totalFine += (long) loan.getRenewalFine() + (long) loan.getLateFine();
    }

    List<MemberReportRow> rows = grouped.values().stream()
        .map(acc -> new MemberReportRow(
            acc.memberId, acc.memberName, acc.returnedCount, acc.lateCount, acc.totalFine))
        .toList();
    return Map.of("from", fromDate.toString(), "to", toDate.toString(), "members", rows);
  }

  private static class ReportAccumulator {
    final Long memberId;
    final String memberName;
    int returnedCount = 0;
    int lateCount = 0;
    long totalFine = 0L;

    ReportAccumulator(Long memberId, String memberName) {
      this.memberId = memberId;
      this.memberName = memberName;
    }
  }

  public Loan createLoan(CreateLoanRequest request) {
    if (request == null || request.getMemberId() == null) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "memberId is required");
    }
    if (request.getBookId() == null) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "bookId is required");
    }
    LocalDate borrowDate = parseStrictDate(request.getBorrowDate(), "borrowDate");
    if (borrowDate.isBefore(getToday())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "borrowDate cannot be in the past");
    }
    Member member = memberRepository.findById(request.getMemberId())
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Member not found"));
    Book book = bookRepository.findById(request.getBookId())
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Book not found"));
    if (loanRepository.countByMemberIdAndStatusIn(member.getId(), ACTIVE_STATUSES) >= MAX_ACTIVE_LOANS) {
      throw new ApiException(HttpStatus.CONFLICT, "A member holds at most 3 loans (RESERVED or BORROWED)");
    }

    Loan loan = new Loan();
    loan.setBook(book);
    loan.setMember(member);
    loan.setBorrowDate(borrowDate);
    loan.setDueDate(borrowDate.plusDays(LOAN_DAYS));
    loan.setStatus(LoanStatus.RESERVED);
    return loanRepository.save(loan);
  }
}
