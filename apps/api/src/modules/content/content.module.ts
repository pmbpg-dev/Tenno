import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import { AdminContentController, PublicContentController } from './content.controller';
import { ContentService } from './content.service';

@Module({
  imports: [UploadsModule],
  controllers: [PublicContentController, AdminContentController],
  providers: [ContentService],
})
export class ContentModule {}
