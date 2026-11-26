package com.mementostudios.demo.mapper;

import org.springframework.data.domain.Page;
import org.springframework.stereotype.Component;

import com.mementostudios.demo.dto.PageResponseDTO;
import com.mementostudios.demo.dto.boothAssignment.BoothAssignmentResponseDTO;
import com.mementostudios.demo.entity.BoothAssignment;

@Component
public class BoothAssignmentMapper {
	
	public BoothAssignmentMapper() {}
    
    public BoothAssignmentResponseDTO toResponse(BoothAssignment assignment) {
        if (assignment == null) {
            return null;
        }
        
        return new BoothAssignmentResponseDTO(
            assignment.getAssignmentId(),
            assignment.getBooth().getBoothId(),
            assignment.getBooth().getBoothName(),
            assignment.getEmployee().getEmployeeId(),
            assignment.getEmployee().getEmployeeName(),  
            assignment.getCreationDate(), 
            assignment.getAssignmentDate(),
            assignment.getBooth().getBoothLocation(),
            assignment.getBooth().getBoothType()
        );
    }
    

    
    public PageResponseDTO<BoothAssignmentResponseDTO> toPageResponse(Page<BoothAssignment> pageBooth) {
    	
        if (pageBooth == null) {
            return null;
        }
    	
    	Page<BoothAssignmentResponseDTO> dto = pageBooth.map(this::toResponse);
		
		return PageResponseDTO.from(dto);
    }
}