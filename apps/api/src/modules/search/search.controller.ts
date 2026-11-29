import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { SearchQueryDto, SuggestQueryDto } from './dto/search.dto';
import { SearchService } from './search.service';

@ApiTags('search')
@Controller({ path: 'search', version: '1' })
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /** Partial, case-insensitive search over store names, product names and category names. Always paginated. */
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get()
  find(@Query() q: SearchQueryDto) {
    return this.search.search(q);
  }

  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Get('suggest')
  suggest(@Query() q: SuggestQueryDto) {
    return this.search.suggest(q.q);
  }
}
