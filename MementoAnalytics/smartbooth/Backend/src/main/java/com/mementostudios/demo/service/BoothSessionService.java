package com.mementostudios.demo.service;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.stereotype.Service;

import com.mementostudios.demo.repository.BoothRepository;
import com.mementostudios.demo.repository.EmployeeRepository;
import com.mementostudios.demo.repository.session.AddOnRepository;
import com.mementostudios.demo.repository.session.BoothPackageRepository;
import com.mementostudios.demo.repository.session.PaymentRepository;
import com.mementostudios.demo.repository.session.PhotoboothSessionRepository;
import com.mementostudios.demo.repository.session.PosTransactionRepository;
import com.mementostudios.demo.repository.session.ReceiptRepository;
import com.mementostudios.demo.repository.session.SessionAddOnRepository;
import com.mementostudios.demo.repository.session.SessionDetailsRepository;

import jakarta.transaction.Transactional;

import com.mementostudios.demo.dto.session.CreateSessionRequestDTO;
import com.mementostudios.demo.dto.session.ReceiptResponseDTO;
import com.mementostudios.demo.entity.Booth.Booth;
import com.mementostudios.demo.entity.Employee.Employee;
import com.mementostudios.demo.entity.Session.AddOn;
import com.mementostudios.demo.entity.Session.BoothPackage;
import com.mementostudios.demo.entity.Session.Payment;
import com.mementostudios.demo.entity.Session.PhotoboothSession;
import com.mementostudios.demo.entity.Session.PosTransaction;
import com.mementostudios.demo.entity.Session.Receipt;
import com.mementostudios.demo.entity.Session.SessionAddOn;
import com.mementostudios.demo.entity.Session.SessionDetails;
import com.mementostudios.demo.entity.Session.SessionStatus;
import com.mementostudios.demo.exception.ResourceNotFoundException;

@Service
public class BoothSessionService {
	
	private final AddOnRepository addOnRepository;
	private final BoothPackageRepository boothPackageRepository;
	private final EmployeeRepository employeeRepository;
	private final BoothRepository boothRepository;
	private final PhotoboothSessionRepository photoboothSessionRepository;
	private final SessionDetailsRepository sessionDetailsRepository;
	private final SessionAddOnRepository sessionAddOnRepository;
	private final PosTransactionRepository posTransactionRepository;
	private final PaymentRepository paymentRepository;
	private final ReceiptRepository receiptRepository;
	
	public BoothSessionService(AddOnRepository addOnRepository, BoothPackageRepository boothPackageRepository,
							EmployeeRepository employeeRepository, BoothRepository boothRepository,
							PhotoboothSessionRepository photoboothSessionRepository, SessionDetailsRepository sessionDetailsRepository,
							SessionAddOnRepository sessionAddOnRepository, PosTransactionRepository posTransactionRepository,
							PaymentRepository paymentRepository, ReceiptRepository receiptRepository) {
		this.addOnRepository = addOnRepository;
		this.boothPackageRepository = boothPackageRepository;
		this.employeeRepository = employeeRepository;
		this.boothRepository = boothRepository;
		this.photoboothSessionRepository = photoboothSessionRepository;
		this.sessionDetailsRepository = sessionDetailsRepository;
		this.sessionAddOnRepository = sessionAddOnRepository;
		this.posTransactionRepository = posTransactionRepository;
		this.paymentRepository = paymentRepository;
		this.receiptRepository = receiptRepository;
	}
	
	public List<BoothPackage> getAllPackages() {
		return boothPackageRepository.findAll();
	}
	
	public List<AddOn> getAllAddOn() {
		return addOnRepository.findAll();
	}
	
	@Transactional
	public ReceiptResponseDTO completeSession(CreateSessionRequestDTO dto, String username) {
	    // 1. Lookup Employee, Booth, and Package
	    Employee employee = employeeRepository.findByUsername(username)
	            .orElseThrow(() -> new ResourceNotFoundException("Employee not found"));
	    Booth booth = boothRepository.findById(dto.getBoothId())
	            .orElseThrow(() -> new ResourceNotFoundException("Booth not found"));
	    BoothPackage pack = boothPackageRepository.findById(dto.getPackageId())
	            .orElseThrow(() -> new ResourceNotFoundException("Package not found"));

	    // 2. Save PhotoboothSession
	    PhotoboothSession session = new PhotoboothSession();
	    session.setEmployee(employee);
	    session.setBooth(booth);
	    session.setSessionStatus(SessionStatus.COMPLETED);
	    photoboothSessionRepository.save(session);

	    // 3. Save SessionDetails (Package)
	    SessionDetails details = new SessionDetails();
	    details.setSession(session);
	    details.setBoothPackage(pack);
	    details.setUnitPrice(pack.getPackagePrice());
	    details.setQuantity(1);
	    details.setSubtotal(pack.getPackagePrice());
	    sessionDetailsRepository.save(details);

	    // 4. Calculate total & save SessionAddOns
	    BigDecimal expectedAmount = pack.getPackagePrice();
	    if (dto.getAddOns() != null) {
	        for (CreateSessionRequestDTO.AddOnItemDTO item : dto.getAddOns()) {
	            if (item.getQuantity() != null && item.getQuantity() > 0) {
	                AddOn addOn = addOnRepository.findById(item.getAddonId())
	                        .orElseThrow(() -> new ResourceNotFoundException("Add-on not found"));

	                SessionAddOn sessionAddOn = new SessionAddOn();
	                sessionAddOn.setSession(session);
	                sessionAddOn.setAddOn(addOn);
	                sessionAddOn.setUnitPrice(addOn.getAddonPrice());
	                sessionAddOn.setQuantity(item.getQuantity());
	                sessionAddOnRepository.save(sessionAddOn);

	                expectedAmount = expectedAmount.add(
	                        addOn.getAddonPrice().multiply(BigDecimal.valueOf(item.getQuantity()))
	                );
	            }
	        }
	    }

	    // 5. Validate payment
	    if (dto.getAmountPaid().compareTo(expectedAmount) < 0) {
	        throw new IllegalArgumentException("Amount paid is less than total amount");
	    }

	    // 6. Save PosTransaction
	    PosTransaction transaction = new PosTransaction();
	    transaction.setSession(session);
	    transaction.setExpectedAmount(expectedAmount);
	    posTransactionRepository.save(transaction);

	    // 7. Save Payment
	    Payment payment = new Payment();
	    payment.setTransaction(transaction);
	    payment.setPaymentMethod(dto.getPaymentMethod());
	    payment.setReferenceNumber(dto.getReferenceNumber());
	    payment.setAmountPaid(dto.getAmountPaid());
	    paymentRepository.save(payment);

	    // 8. Save Receipt
	    String receiptNo = "REC-" + System.currentTimeMillis();
	    Receipt receipt = new Receipt();
	    receipt.setTransaction(transaction);
	    receipt.setReceiptNumber(receiptNo);
	    receipt.setTotalAmount(expectedAmount);
	    receiptRepository.save(receipt);

	    BigDecimal change = dto.getAmountPaid().subtract(expectedAmount);
	    return new ReceiptResponseDTO(
	            receiptNo, booth.getBoothName(), employee.getEmployeeName(),
	            pack.getPackageName(), expectedAmount, dto.getAmountPaid(),
	            change, dto.getPaymentMethod(), dto.getReferenceNumber(),
	            receipt.getReceiptTimestamp()
	    );
	}

}
