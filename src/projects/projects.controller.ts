import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ForbiddenException, ParseIntPipe, HttpCode } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard'; 

@Controller('projects')
@UseGuards(JwtAuthGuard) 
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post()
  @HttpCode(200) 
  create(@Body() createProjectDto: CreateProjectDto, @Req() req: any) {
    return this.projectsService.create(createProjectDto, req.user?.id);
  }

  @Get()
  findAll() {
    return this.projectsService.findAll();
  }

  @Get('deleted')
  @HttpCode(200) 
  findDeleted(@Req() req: any) {
    if (req.user.role !== 'ADMIN') {
      throw new ForbiddenException('Only administrators can view deleted projects');
    }
    return this.projectsService.findDeleted();
  }

  @Get(':projectId/workload')
  getWorkload(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.getWorkload(projectId);
  }

  @Get(':projectId')
  findOne(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.findOne(projectId);
  }

  @Patch(':projectId')
  @HttpCode(200)
  async update(
    @Param('projectId', ParseIntPipe) projectId: number, 
    @Body() updateProjectDto: UpdateProjectDto, @Req() req: any
  ) {
    await this.projectsService.update(projectId, updateProjectDto, req.user?.id);
    
  }

  @Delete(':projectId')
  @HttpCode(200) 
  async remove(@Param('projectId', ParseIntPipe) projectId: number, @Req() req: any) {
    if (req.user.role !== 'ADMIN') {
      throw new ForbiddenException('Only administrators can delete projects');
    }
    await this.projectsService.remove(projectId, req.user?.id);
  }

  @Post(':projectId/restore')
  @HttpCode(200) 
  async restore(@Param('projectId', ParseIntPipe) projectId: number, @Req() req: any) {
    if (req.user.role !== 'ADMIN') {
      throw new ForbiddenException('Only administrators can restore projects');
    }
    await this.projectsService.restore(projectId);
  }
}