package com.mementostudios.demo.dto.session;

import java.math.BigDecimal;
import java.util.List;

import com.mementostudios.demo.entity.Session.PaymentMethod;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public class CreateSessionRequestDTO {

    @NotBlank(message = "Booth ID is required")
    private String boothId;

    @NotNull(message = "Package ID is required")
    private Integer packageId;

    @NotNull(message = "Payment method is required")
    private PaymentMethod paymentMethod;

    private String referenceNumber;

    @NotNull(message = "Amount paid is required")
    @Positive(message = "Amount paid must be greater than zero")
    private BigDecimal amountPaid;

    @Valid
    private List<AddOnItemDTO> addOns;

    public CreateSessionRequestDTO() {}

    public String getBoothId() { return boothId; }
    public void setBoothId(String boothId) { this.boothId = boothId; }

    public Integer getPackageId() { return packageId; }
    public void setPackageId(Integer packageId) { this.packageId = packageId; }

    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(PaymentMethod paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getReferenceNumber() { return referenceNumber; }
    public void setReferenceNumber(String referenceNumber) { this.referenceNumber = referenceNumber; }

    public BigDecimal getAmountPaid() { return amountPaid; }
    public void setAmountPaid(BigDecimal amountPaid) { this.amountPaid = amountPaid; }

    public List<AddOnItemDTO> getAddOns() { return addOns; }
    public void setAddOns(List<AddOnItemDTO> addOns) { this.addOns = addOns; }

    public static class AddOnItemDTO {

        @NotNull(message = "Add-on ID is required")
        private Integer addonId;

        @NotNull(message = "Quantity is required")
        @Min(value = 1, message = "Quantity must be at least 1")
        private Integer quantity;

        public AddOnItemDTO() {}

        public Integer getAddonId() { return addonId; }
        public void setAddonId(Integer addonId) { this.addonId = addonId; }

        public Integer getQuantity() { return quantity; }
        public void setQuantity(Integer quantity) { this.quantity = quantity; }
    }
}