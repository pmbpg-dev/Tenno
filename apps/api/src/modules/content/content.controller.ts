import {
  Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CacheNS } from '../cache/cache.service';
import { InvalidateCache } from '../cache/invalidate-cache';
import { imageUploadOptions, requireFile } from '../uploads/upload.constants';
import { ContentService } from './content.service';
import {
  CreateBannerDto, CreateCollectionDto, PublicBannersQueryDto, ReorderDto, UpdateBannerDto, UpdateCollectionDto, UploadKindParam,
} from './dto/content.dto';

@ApiTags('content')
@Controller({ version: '1' })
export class PublicContentController {
  constructor(private readonly content: ContentService) {}

  @Public() @Get('banners')
  banners(@Query() q: PublicBannersQueryDto) {
    return this.content.listPublicBanners(q.type);
  }

  @Public() @Get('collections')
  collections() {
    return this.content.listPublicCollections();
  }
}

const CONTENT = CacheNS.CONTENT;

@ApiTags('admin-content')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller({ path: 'admin', version: '1' })
export class AdminContentController {
  constructor(private readonly content: ContentService) {}

  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('uploads/:kind')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions))
  upload(@Param() p: UploadKindParam, @UploadedFile() file?: Express.Multer.File) {
    return this.content.uploadImage(p.kind, requireFile(file));
  }

  // Banners
  @Get('banners') listBanners() { return this.content.listAdminBanners(); }

  @InvalidateCache(CONTENT) @Post('banners')
  createBanner(@Body() dto: CreateBannerDto) { return this.content.createBanner(dto); }

  @InvalidateCache(CONTENT) @Put('banners/order')
  reorderBanners(@Body() dto: ReorderDto) { return this.content.reorderBanners(dto.ids); }

  @InvalidateCache(CONTENT) @Patch('banners/:id')
  updateBanner(@Param('id') id: string, @Body() dto: UpdateBannerDto) { return this.content.updateBanner(id, dto); }

  @InvalidateCache(CONTENT) @HttpCode(204) @Delete('banners/:id')
  deleteBanner(@Param('id') id: string) { return this.content.deleteBanner(id); }

  // Featured collections
  @Get('collections') listCollections() { return this.content.listAdminCollections(); }

  @InvalidateCache(CONTENT) @Post('collections')
  createCollection(@Body() dto: CreateCollectionDto) { return this.content.createCollection(dto); }

  @InvalidateCache(CONTENT) @Put('collections/order')
  reorderCollections(@Body() dto: ReorderDto) { return this.content.reorderCollections(dto.ids); }

  @InvalidateCache(CONTENT) @Patch('collections/:id')
  updateCollection(@Param('id') id: string, @Body() dto: UpdateCollectionDto) { return this.content.updateCollection(id, dto); }

  @InvalidateCache(CONTENT) @HttpCode(204) @Delete('collections/:id')
  deleteCollection(@Param('id') id: string) { return this.content.deleteCollection(id); }
}
