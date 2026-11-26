package com.mementostudios.demo.config;

import java.math.BigDecimal;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.mementostudios.demo.entity.Employee.Employee;
import com.mementostudios.demo.entity.Employee.EmployeeRole;
import com.mementostudios.demo.entity.Employee.WorkStatus;
import com.mementostudios.demo.entity.Session.AddOn;
import com.mementostudios.demo.entity.Session.BoothPackage;
import com.mementostudios.demo.repository.EmployeeRepository;
import com.mementostudios.demo.repository.session.AddOnRepository;
import com.mementostudios.demo.repository.session.BoothPackageRepository;

@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger LOGGER = LoggerFactory.getLogger(DataInitializer.class);

    private final EmployeeRepository employeeRepository;
    private final PasswordEncoder passwordEncoder;
    private final BoothPackageRepository boothPackageRepository;
    private final AddOnRepository addOnRepository;
    private final String adminPassword;

    public DataInitializer(EmployeeRepository employeeRepository, PasswordEncoder passwordEncoder,
            BoothPackageRepository boothPackageRepository, AddOnRepository addOnRepository,
            @Value("${SMARTBOOTH_ADMIN_PASSWORD:}") String adminPassword) {
        this.employeeRepository = employeeRepository;
        this.passwordEncoder = passwordEncoder;
        this.boothPackageRepository = boothPackageRepository;
        this.addOnRepository = addOnRepository;
        this.adminPassword = adminPassword;
    }

    @Override
    public void run(String... args) {
        if (!adminPassword.isBlank() && !employeeRepository.existsByUsername("admin")) {
            Employee admin = new Employee();
            admin.setEmployeeName("Prince Benitez");
            admin.setUsername("admin");
            admin.setEmail("admin@mementostudios.com");
            admin.setPassword(passwordEncoder.encode(adminPassword));
            admin.setContactNumber("09123456789");
            admin.setEmployeeRole(EmployeeRole.ADMIN);
            admin.setWorkStatus(WorkStatus.ON_DUTY);
            admin.setActive(true);

            employeeRepository.save(admin);
            LOGGER.info("Created the initial SmartBooth admin account.");
        } 
        
        if (!boothPackageRepository.existsByPackageName("Package A")) {
        	BoothPackage packages = new BoothPackage();
        	packages.setPackageName("Package A");
        	packages.setPackagePrice(new BigDecimal("250.00"));
        	packages.setPhotoStripsQuantity(2);
        	boothPackageRepository.save(packages);	
        }
        
        if (!boothPackageRepository.existsByPackageName("Package B")) {
        	BoothPackage packages = new BoothPackage();
        	packages.setPackageName("Package B");
        	packages.setPackagePrice(new BigDecimal("350.00"));
        	packages.setPhotoStripsQuantity(4);
        	boothPackageRepository.save(packages);	
        }
        
        if (!addOnRepository.existsByAddonName("Extra Photostrip")) {
        	AddOn add = new AddOn();
        	add.setAddonName("Extra Photostrip");
        	add.setAddonPrice(new BigDecimal("100.00"));
        	addOnRepository.save(add);
        }
        
    }
}
