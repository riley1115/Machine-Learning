package com.mementostudios.demo.dto.session;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.mementostudios.demo.entity.Session.PaymentMethod;

public class ReceiptResponseDTO {

    private String receiptNumber;
    private String boothName;
    private String attendantName;
    private String packageName;
    private BigDecimal totalAmount;
    private BigDecimal amountPaid;
    private BigDecimal changeAmount;
    private PaymentMethod paymentMethod;
    private String referenceNumber;
    private LocalDateTime receiptTimestamp;

    public ReceiptResponseDTO() {}

    public ReceiptResponseDTO(String receiptNumber, String boothName, String attendantName,
                              String packageName, BigDecimal totalAmount, BigDecimal amountPaid,
                              BigDecimal changeAmount, PaymentMethod paymentMethod,
                              String referenceNumber, LocalDateTime receiptTimestamp) {
        this.receiptNumber = receiptNumber;
        this.boothName = boothName;
        this.attendantName = attendantName;
        this.packageName = packageName;
        this.totalAmount = totalAmount;
        this.amountPaid = amountPaid;
        this.changeAmount = changeAmount;
        this.paymentMethod = paymentMethod;
        this.referenceNumber = referenceNumber;
        this.receiptTimestamp = receiptTimestamp;
    }

    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String receiptNumber) { this.receiptNumber = receiptNumber; }

    public String getBoothName() { return boothName; }
    public void setBoothName(String boothName) { this.boothName = boothName; }

    public String getAttendantName() { return attendantName; }
    public void setAttendantName(String attendantName) { this.attendantName = attendantName; }

    public String getPackageName() { return packageName; }
    public void setPackageName(String packageName) { this.packageName = packageName; }

    public BigDecimal getTotalAmount() { return totalAmount; }
    public void setTotalAmount(BigDecimal totalAmount) { this.totalAmount = totalAmount; }

    public BigDecimal getAmountPaid() { return amountPaid; }
    public void setAmountPaid(BigDecimal amountPaid) { this.amountPaid = amountPaid; }

    public BigDecimal getChangeAmount() { return changeAmount; }
    public void setChangeAmount(BigDecimal changeAmount) { this.changeAmount = changeAmount; }

    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(PaymentMethod paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getReferenceNumber() { return referenceNumber; }
    public void setReferenceNumber(String referenceNumber) { this.referenceNumber = referenceNumber; }

    public LocalDateTime getReceiptTimestamp() { return receiptTimestamp; }
    public void setReceiptTimestamp(LocalDateTime receiptTimestamp) { this.receiptTimestamp = receiptTimestamp; }
}