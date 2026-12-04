#import <React/RCTViewManager.h>

@interface SommetPullDownControl : UIButton
@property (nonatomic, copy) NSArray<NSDictionary *> *choices;
@property (nonatomic, strong) NSNumber *selectedValue;
@property (nonatomic, copy) RCTDirectEventBlock onChoiceSelect;
- (void)setControlTitle:(NSString *)title;
- (void)setControlColor:(UIColor *)color;
@end

@implementation SommetPullDownControl

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    UIButtonConfiguration *config = UIButtonConfiguration.plainButtonConfiguration;
    UIImageSymbolConfiguration *symbol = [UIImageSymbolConfiguration configurationWithPointSize:12
                                                                                         weight:UIImageSymbolWeightSemibold];
    config.image = [UIImage systemImageNamed:@"chevron.down" withConfiguration:symbol];
    config.imagePlacement = NSDirectionalRectEdgeTrailing;
    config.imagePadding = 6;
    config.contentInsets = NSDirectionalEdgeInsetsMake(0, 12, 0, 10);
    config.titleLineBreakMode = NSLineBreakByTruncatingTail;
    self.configuration = config;
    self.contentHorizontalAlignment = UIControlContentHorizontalAlignmentFill;
    self.showsMenuAsPrimaryAction = YES;
    self.isAccessibilityElement = YES;
    if (@available(iOS 16.0, *)) {
      self.preferredMenuElementOrder = UIContextMenuConfigurationElementOrderFixed;
    }
  }
  return self;
}

- (void)setControlTitle:(NSString *)title
{
  UIButtonConfiguration *config = self.configuration;
  config.title = title;
  self.configuration = config;
  self.accessibilityLabel = title;
}

- (void)setControlColor:(UIColor *)color
{
  UIButtonConfiguration *config = self.configuration;
  config.baseForegroundColor = color;
  self.configuration = config;
}

- (void)setChoices:(NSArray<NSDictionary *> *)choices
{
  _choices = [choices copy];
  [self rebuildChoicesMenu];
}

- (void)setSelectedValue:(NSNumber *)selectedValue
{
  _selectedValue = selectedValue;
  [self rebuildChoicesMenu];
}

- (void)rebuildChoicesMenu
{
  NSMutableArray<UIAction *> *actions = [NSMutableArray new];
  __weak SommetPullDownControl *weakSelf = self;
  for (NSDictionary *choice in self.choices) {
    NSString *title = [RCTConvert NSString:choice[@"label"]];
    NSNumber *value = [RCTConvert NSNumber:choice[@"value"]];
    if (!title || !value) continue;

    UIAction *action = [UIAction actionWithTitle:title image:nil identifier:nil handler:^(__unused UIAction *action) {
      SommetPullDownControl *button = weakSelf;
      if (button.enabled && button.onChoiceSelect) {
        button.onChoiceSelect(@{ @"value": value });
      }
    }];
    action.state = [value isEqualToNumber:self.selectedValue] ? UIMenuElementStateOn : UIMenuElementStateOff;
    [actions addObject:action];
  }
  self.menu = actions.count > 0 ? [UIMenu menuWithTitle:@"" children:actions] : nil;
}

@end

@interface SommetPullDownButtonManager : RCTViewManager
@end

@implementation SommetPullDownButtonManager

RCT_EXPORT_MODULE(SommetPullDownButton)

- (UIView *)view
{
  return [[SommetPullDownControl alloc] initWithFrame:CGRectZero];
}

RCT_EXPORT_VIEW_PROPERTY(choices, NSArray)
RCT_EXPORT_VIEW_PROPERTY(selectedValue, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(enabled, BOOL)
RCT_EXPORT_VIEW_PROPERTY(onChoiceSelect, RCTDirectEventBlock)

RCT_CUSTOM_VIEW_PROPERTY(label, NSString, SommetPullDownControl)
{
  [view setControlTitle:[RCTConvert NSString:json]];
}

RCT_CUSTOM_VIEW_PROPERTY(foregroundColor, UIColor, SommetPullDownControl)
{
  [view setControlColor:[RCTConvert UIColor:json]];
}

RCT_CUSTOM_VIEW_PROPERTY(darkAppearance, BOOL, SommetPullDownControl)
{
  view.overrideUserInterfaceStyle = json
      ? ([RCTConvert BOOL:json] ? UIUserInterfaceStyleDark : UIUserInterfaceStyleLight)
      : UIUserInterfaceStyleUnspecified;
}

@end
